import { beforeEach, expect, test, vi } from 'vitest'
import { openSession } from '../src/content/pipSession'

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
  expect([...doc.querySelectorAll('#bar button')].map(b => b.id)).toEqual(['back', 'play', 'fwd', 'rotate'])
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
