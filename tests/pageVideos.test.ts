import { beforeEach, expect, test, vi } from 'vitest'
import { handleMessage, listVideos } from '../src/content/pageVideos'

function sized(v: HTMLVideoElement, w: number, h: number) {
  v.getBoundingClientRect = () => ({ width: w, height: h, top: 0, left: 0, right: w, bottom: h, x: 0, y: 0, toJSON() {} })
}

beforeEach(() => {
  document.body.innerHTML = '<video aria-label="Trailer"></video><video></video><video title="Clip"></video>'
  const [a, b, c] = document.querySelectorAll('video')
  sized(a, 640, 360)
  sized(b, 50, 30) // an ad or a hidden preview
  sized(c, 320, 180)
})

test('listVideos keeps only videos big enough to float, with labels', () => {
  expect(listVideos().map(v => [v.index, v.label])).toEqual([[0, 'Trailer'], [2, 'Clip']])
})

test('list replies with the site and its videos', () => {
  const reply = handleMessage({ type: 'list' }, () => {}, true)
  expect(reply).toMatchObject({ host: location.hostname, supported: true, videos: [{ index: 0 }, { index: 2 }] })
})

test('show scrolls to the video and points the Float button at it', () => {
  const c = document.querySelectorAll('video')[2]
  c.scrollIntoView = vi.fn()
  const showOn = vi.fn()
  handleMessage({ type: 'show', index: 2 }, showOn, true)
  expect(c.scrollIntoView).toHaveBeenCalled()
  expect(showOn).toHaveBeenCalledWith(c)
})
