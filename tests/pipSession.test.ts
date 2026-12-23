import { beforeEach, expect, test, vi } from 'vitest'
import { openSession, prefs } from '../src/content/pipSession'

// A same-origin iframe stands in for the Document Picture-in-Picture window.
function fakePip() {
  ;(window as any).documentPictureInPicture = {
    window: null,
    requestWindow: async () => {
      const f = document.createElement('iframe')
      document.body.append(f)
      return f.contentWindow!
    },
  }
}

beforeEach(() => {
  document.body.innerHTML = '<div id="a"><video></video></div><div id="b"><video></video></div>'
  fakePip()
})

test('opening a second session restores the first video', async () => {
  const [a, b] = document.querySelectorAll('video')
  await openSession(a)
  const session = await openSession(b)
  expect(a.parentElement?.id).toBe('a')
  expect(session.main).toBe(b)
  expect(b.ownerDocument).toBe(session.window.document)
})

test('close puts the video back with its own style and class', async () => {
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  s.rotate(90)
  s.close()
  expect(a.parentElement?.id).toBe('a')
  expect(a.getAttribute('style')).toBeNull()
  expect(a.getAttribute('class')).toBeNull()
})

test('a site writing inline size onto the floated video does not move it', async () => {
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  a.style.width = '854px'
  a.style.height = '480px'
  a.style.left = '0px'
  const cs = s.window.getComputedStyle(a)
  expect(cs.width).toBe(s.window.innerWidth + 'px')
  expect(cs.left).toBe('50%')
})

test('a second Float while the window is opening is ignored', async () => {
  const [a, b] = document.querySelectorAll('video')
  const p1 = openSession(a)
  const p2 = openSession(b)
  expect(await p2).toBe(await p1)
  expect(b.parentElement?.id).toBe('b')
})

test('works when the window blocks innerHTML (Trusted Types)', async () => {
  const req = (window as any).documentPictureInPicture.requestWindow
  ;(window as any).documentPictureInPicture.requestWindow = async () => {
    const w: Window = await req()
    for (const el of [w.document.body, w.document.head]) {
      Object.defineProperty(el, 'innerHTML', { set() { throw new TypeError('This document requires TrustedHTML') } })
    }
    return w
  }
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  expect(s.window.document.getElementById('play')).not.toBeNull()
})

test('skip buttons and arrow keys move the main video by the skip amount', async () => {
  const [a] = document.querySelectorAll('video')
  Object.defineProperty(a, 'duration', { value: 60 })
  Object.defineProperty(a, 'currentTime', { value: 20, writable: true })
  const s = await openSession(a)
  const doc = s.window.document
  ;(doc.getElementById('fwd') as HTMLButtonElement).click()
  expect(a.currentTime).toBe(25)
  ;(doc.getElementById('back') as HTMLButtonElement).click()
  expect(a.currentTime).toBe(20)
  doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
  expect(a.currentTime).toBe(15)
  doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
  expect(a.currentTime).toBe(20)
})

test('one rotate button turns right, Shift+click turns left; no second-video buttons', async () => {
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  const doc = s.window.document
  const rot = doc.getElementById('rotate') as HTMLButtonElement
  const angle = () => (doc.querySelector('style:last-of-type')!.textContent!.match(/rotate\((\d+)deg\)/) || [])[1]
  rot.click()
  expect(angle()).toBe('90')
  rot.dispatchEvent(new MouseEvent('click', { shiftKey: true }))
  expect(angle()).toBe('0')
  expect([...doc.querySelectorAll('#bar > button')].map(b => b.id)).toEqual(['back', 'play', 'fwd', 'more'])
  expect([...doc.querySelectorAll('#menu > *')].map(b => b.id)).toEqual(['time', 'rotate', 'mirror', 'speed', 'loop', 'download', 'save'])
})

test('rotating swaps the window width and height', async () => {
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  const w = s.window.innerWidth, h = s.window.innerHeight
  s.window.resizeBy = vi.fn()
  s.rotate(90)
  expect(s.window.resizeBy).toHaveBeenCalledWith(h - w, w - h)
})

test('a window that refuses to resize still rotates', async () => {
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  s.window.resizeBy = () => { throw new DOMException('needs user activation', 'NotAllowedError') }
  expect(() => s.rotate(90)).not.toThrow()
  expect(s.window.document.querySelector('style:last-of-type')!.textContent).toContain('rotate(90deg)')
})

function timed(v: HTMLVideoElement, current: number, duration: number) {
  Object.defineProperty(v, 'duration', { value: duration, configurable: true })
  Object.defineProperty(v, 'currentTime', { value: current, writable: true, configurable: true })
}

test('the time label shows watched / total and follows playback', async () => {
  const [a] = document.querySelectorAll('video')
  timed(a, 65, 600)
  const s = await openSession(a)
  const doc = s.window.document
  expect(doc.getElementById('time')!.textContent).toBe('1:05 / 10:00')
  expect(parseFloat((doc.getElementById('fill') as HTMLElement).style.width)).toBeCloseTo((65 / 600) * 100, 3)
  a.currentTime = 300
  a.dispatchEvent(new Event('timeupdate'))
  expect(doc.getElementById('time')!.textContent).toBe('5:00 / 10:00')
  expect(doc.getElementById('seek')!.getAttribute('aria-valuenow')).toBe('300')
})

test('clicking the progress bar jumps to that point', async () => {
  const [a] = document.querySelectorAll('video')
  timed(a, 0, 600)
  const s = await openSession(a)
  const bar = s.window.document.getElementById('seek')!
  bar.getBoundingClientRect = () => ({ left: 0, width: 400, top: 0, height: 6, right: 400, bottom: 6, x: 0, y: 0, toJSON() {} })
  bar.setPointerCapture = () => {} // jsdom lacks it
  bar.dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, bubbles: true }))
  bar.dispatchEvent(new PointerEvent('pointerup', { clientX: 100, bubbles: true }))
  expect(a.currentTime).toBe(150)
})

test('a live stream shows LIVE instead of a total', async () => {
  const [a] = document.querySelectorAll('video')
  timed(a, 42, Infinity)
  const s = await openSession(a)
  expect(s.window.document.getElementById('time')!.textContent).toBe('LIVE')
})

const geometry = (s: { window: Window }) => s.window.document.querySelector('style:last-of-type')!.textContent!
const press = (s: { window: Window }, id: string, shiftKey = false) =>
  s.window.document.getElementById(id)!.dispatchEvent(new MouseEvent('click', { shiftKey }))

test('mirror flips the picture and flips it back', async () => {
  const s = await openSession(document.querySelector('video')!)
  press(s, 'mirror')
  expect(geometry(s)).toContain('scaleX(-1)')
  s.window.document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }))
  expect(geometry(s)).not.toContain('scaleX(-1)')
})

test('speed steps up and down, and the page gets its own speed back', async () => {
  const a = document.querySelector('video')!
  a.playbackRate = 1.5
  const s = await openSession(a)
  press(s, 'speed')
  expect(a.playbackRate).toBe(1.75)
  press(s, 'speed', true)
  press(s, 'speed', true)
  expect(a.playbackRate).toBe(1.25)
  s.close()
  expect(a.playbackRate).toBe(1.5)
})

test('A-B loop: set A, set B, repeat, then clear', async () => {
  const a = document.querySelector('video')!
  timed(a, 10, 600)
  const s = await openSession(a)
  press(s, 'loop')
  a.currentTime = 20
  press(s, 'loop')
  expect(a.currentTime).toBe(10)
  a.currentTime = 20.1
  a.dispatchEvent(new Event('timeupdate'))
  expect(a.currentTime).toBe(10)
  press(s, 'loop')
  a.currentTime = 20.1
  a.dispatchEvent(new Event('timeupdate'))
  expect(a.currentTime).toBe(20.1)
})

test('A-B points set backwards still loop, and a new video clears them', async () => {
  const a = document.querySelector('video')!
  timed(a, 20, 600)
  const s = await openSession(a)
  press(s, 'loop')
  a.currentTime = 10
  press(s, 'loop')
  a.currentTime = 25
  a.dispatchEvent(new Event('timeupdate'))
  expect(a.currentTime).toBe(10)
  a.dispatchEvent(new Event('emptied'))
  a.currentTime = 25
  a.dispatchEvent(new Event('timeupdate'))
  expect(a.currentTime).toBe(25)
})

test('a remembered site opens with its rule and saves changes to it', async () => {
  const set = vi.fn(async (_: any) => {})
  ;(globalThis as any).chrome = { storage: { local: { set } } }
  prefs.siteRules = { [location.hostname]: { angle: 90, mirror: true, speed: 0.5 } }
  const a = document.querySelector('video')!
  const s = await openSession(a)
  expect(geometry(s)).toContain('rotate(90deg) scaleX(-1)')
  expect(a.playbackRate).toBe(0.5)
  press(s, 'mirror')
  expect(set).toHaveBeenLastCalledWith({ siteRules: { [location.hostname]: { angle: 90, mirror: false, speed: 0.5 } } })
  prefs.siteRules = {}
  set.mockClear()
  press(s, 'mirror')
  expect(set).not.toHaveBeenCalled()
})

test('a pin opens at its own size, cropped, without video-only controls or saving its size', async () => {
  const set = vi.fn(async (_: any) => {})
  ;(globalThis as any).chrome = { storage: { local: { set } } }
  const request = vi.spyOn((window as any).documentPictureInPicture, 'requestWindow')
  const s = await openSession(document.querySelector('video')!, { width: 300, height: 200, crop: 'inset(1% 2% 3% 4%)' })
  expect(request).toHaveBeenCalledWith({ width: 300, height: 200 })
  expect(geometry(s)).toContain('object-view-box:inset(1% 2% 3% 4%)')
  const shown = (sel: string) => [...s.window.document.querySelectorAll<HTMLElement>(sel)].filter(e => !e.hidden).map(e => e.id)
  expect(shown('#bar > button')).toEqual(['play', 'more'])
  expect(shown('#menu > *')).toEqual(['rotate', 'mirror'])
  vi.useFakeTimers()
  s.window.dispatchEvent(new Event('resize'))
  vi.runAllTimers()
  vi.useRealTimers()
  expect(set).not.toHaveBeenCalled()
})

test('a pin keeps the shape of the picked part, so nothing outside it can show', async () => {
  const s = await openSession(document.querySelector('video')!, { width: 300, height: 200, crop: 'inset(0% 50% 50% 0%)' })
  const [, w, h] = geometry(s).match(/width:([\d.]+)px!important;height:([\d.]+)px/)!.map(Number)
  expect(w / h).toBeCloseTo(300 / 200, 3)
  expect(w).toBeLessThanOrEqual(s.window.innerWidth)
  expect(h).toBeLessThanOrEqual(s.window.innerHeight)
})

test('the menu starts closed, stays open while used, and closes on ☰, Escape or a click on the video', async () => {
  const s = await openSession(document.querySelector('video')!)
  const doc = s.window.document
  const more = doc.getElementById('more')!, menu = doc.getElementById('menu')!
  const isOpen = () => {
    expect(more.getAttribute('aria-expanded')).toBe(String(!menu.hidden))
    return !menu.hidden
  }
  const press = (el: Element) => { el.dispatchEvent(new Event('pointerdown', { bubbles: true })); (el as HTMLElement).click() }
  expect(isOpen()).toBe(false)
  press(more)
  expect(isOpen()).toBe(true)
  press(doc.getElementById('mirror')!)
  expect(isOpen()).toBe(true)
  press(more)
  expect(isOpen()).toBe(false)
  press(more)
  doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  expect(isOpen()).toBe(false)
  press(more)
  press(s.main)
  expect(isOpen()).toBe(false)
})

test('⬇ offers the qualities, downloads the picked one and shows the answer', async () => {
  const sendMessage = vi.fn(async () => '')
  ;(globalThis as any).chrome = { runtime: { sendMessage } }
  document.title = 'My clip'
  const v = document.querySelector('video')!
  v.innerHTML = '<source src="https://cdn.test/a-720p.mp4"><source src="https://cdn.test/a-360p.mp4">'
  Object.defineProperty(v, 'currentSrc', { value: 'https://cdn.test/a-720p.mp4' })
  const s = await openSession(v)
  const doc = s.window.document, save = doc.getElementById('save')!
  expect(save.hidden).toBe(true)
  doc.getElementById('download')!.click()
  const picks = [...save.querySelectorAll('button')]
  expect(picks.map(b => b.textContent)).toEqual(['720p MP4', '360p MP4'])
  picks[1].click()
  expect(sendMessage).toHaveBeenCalledWith({ type: 'download', url: 'https://cdn.test/a-360p.mp4', title: 'My clip' })
  await vi.waitFor(() => expect(save.textContent).toMatch(/Saving/))
  sendMessage.mockResolvedValue('The site refused.')
  doc.getElementById('download')!.click()
  save.querySelector('button')!.click()
  await vi.waitFor(() => expect(save.textContent).toBe('The site refused.'))
})

test('with A–B set, ⬇ can save only that part and shows the progress', async () => {
  const sendMessage = vi.fn(async (_: any) => '')
  const port = { postMessage: vi.fn(), disconnect: vi.fn(), onMessage: { addListener: (f: any) => { port.say = f } }, onDisconnect: { addListener: (f: any) => { port.drop = f } } } as any
  ;(globalThis as any).chrome = { runtime: { sendMessage, connect: vi.fn(() => port) } }
  document.title = 'My clip'
  const v = document.querySelector('video')!
  Object.defineProperty(v, 'currentSrc', { value: 'https://cdn.test/a-720p.mp4' })
  Object.defineProperty(v, 'duration', { value: 600, configurable: true })
  const s = await openSession(v)
  const doc = s.window.document, save = doc.getElementById('save')!, get = doc.getElementById('download') as HTMLButtonElement
  const pick = (text: string) => [...save.querySelectorAll('button')].find(b => b.textContent === text)!
  get.click()
  expect(save.textContent).toMatch(/A–B/) // a hint, as no part is marked yet
  get.click()
  v.currentTime = 65; doc.getElementById('loop')!.click()
  v.currentTime = 70; doc.getElementById('loop')!.click()

  get.click()
  expect(pick('Only 1:05–1:10').getAttribute('aria-pressed')).toBe('true')
  pick('Whole video').click()
  expect(pick('Whole video').getAttribute('aria-pressed')).toBe('true')
  pick('Only 1:05–1:10').click()
  pick('720p MP4').click()
  await vi.waitFor(() => expect(port.postMessage).toHaveBeenCalledWith({ url: 'https://cdn.test/a-720p.mp4', a: 65, b: 70, title: 'My clip 1.05-1.10' }))
  expect(sendMessage).toHaveBeenCalledWith({ type: 'trim-ready' })
  expect(get.disabled).toBe(true)
  port.say({ progress: 0.42 })
  expect(save.textContent).toBe('Cutting… 42%')
  port.say({ done: '' })
  expect(save.textContent).toMatch(/Saving/)
  expect(get.disabled).toBe(false)

  get.click(); pick('720p MP4').click()
  await vi.waitFor(() => expect(port.postMessage).toHaveBeenCalledTimes(2))
  port.drop()
  expect(save.textContent).toMatch(/stopped/i)
  expect(get.disabled).toBe(false)
})
