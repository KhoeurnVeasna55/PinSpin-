import { beforeEach, expect, test } from 'vitest'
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

test('addSecond ignores the main video', async () => {
  const [a] = document.querySelectorAll('video')
  const s = await openSession(a)
  s.addSecond(a)
  expect(s.second).toBeNull()
})

test('swap exchanges main and second', async () => {
  const [a, b] = document.querySelectorAll('video')
  const s = await openSession(a)
  s.addSecond(b)
  s.swap()
  expect(s.main).toBe(b)
  expect(s.second).toBe(a)
})

test('close restores both videos', async () => {
  const [a, b] = document.querySelectorAll('video')
  const s = await openSession(a)
  s.addSecond(b)
  s.swap()
  s.close()
  expect(a.parentElement?.id).toBe('a')
  expect(b.parentElement?.id).toBe('b')
  expect(a.getAttribute('style')).toBeNull()
  expect(b.getAttribute('class')).toBeNull()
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

test('a leftover drag handler does not touch the video after close', async () => {
  const [a, b] = document.querySelectorAll('video')
  const s = await openSession(a)
  s.addSecond(b)
  b.setPointerCapture = () => {} // jsdom lacks it
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
  s.close()
  b.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }))
  expect(b.getAttribute('class')).toBeNull()
  expect(b.getAttribute('style')).toBeNull()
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
