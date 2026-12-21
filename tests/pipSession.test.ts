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
