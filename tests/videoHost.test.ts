import { expect, test } from 'vitest'
import { takeVideo } from '../src/content/videoHost'

test('restore returns place, style and controls', () => {
  document.body.innerHTML = '<div id="a"><video style="width: 10px"></video><p></p></div><div id="b"></div>'
  const v = document.querySelector('video')!
  const restore = takeVideo(v, document.getElementById('b')!)
  v.style.width = '100%'; v.controls = true
  restore()
  expect(v.nextElementSibling?.tagName).toBe('P')
  expect(v.getAttribute('style')).toBe('width: 10px')
  expect(v.controls).toBe(false)
})
test('restore does not throw when the page removed the placeholder', () => {
  document.body.innerHTML = '<div id="a"><video></video></div><div id="b"></div>'
  const v = document.querySelector('video')!
  const restore = takeVideo(v, document.getElementById('b')!)
  document.getElementById('a')!.remove()
  expect(restore).not.toThrow()
  expect(v.isConnected).toBe(false)
})

test('restore returns the class attribute', () => {
  document.body.innerHTML = '<div id="a"><video class="x"></video></div><div id="b"></div>'
  const v = document.querySelector('video')!
  const restore = takeVideo(v, document.getElementById('b')!)
  v.className = 'main'
  restore()
  expect(v.getAttribute('class')).toBe('x')
})
