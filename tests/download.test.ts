import { beforeEach, expect, test, vi } from 'vitest'
import { downloadChoices } from '../src/content/downloads'
import { cleanName, saveVideo } from '../src/background/save'

const video = (html: string, currentSrc: string, height = 0) => {
  document.body.innerHTML = html
  const v = document.querySelector('video')!
  Object.defineProperty(v, 'currentSrc', { value: currentSrc })
  Object.defineProperty(v, 'videoHeight', { value: height })
  return v
}

test('lists every quality the page offers, best first', () => {
  const v = video(`<video>
    <source src="https://cdn.test/a-480p.mp4">
    <source src="https://cdn.test/a.mp4" size="1080">
    <source src="https://cdn.test/a.webm" label="720p">
    <source src="https://cdn.test/a.m3u8">
    <source src="https://cdn.test/a-480p.mp4"></video>`, 'https://cdn.test/a-480p.mp4', 480)
  expect(downloadChoices(v, 'site.test')).toEqual([
    { label: '1080p MP4', url: 'https://cdn.test/a.mp4' },
    { label: '720p WEBM', url: 'https://cdn.test/a.webm' },
    { label: '480p MP4', url: 'https://cdn.test/a-480p.mp4' },
  ])
})

test('uses only the playing file when the page has moved on from its source tags', () => {
  const v = video('<video><source src="https://cdn.test/old.mp4"></video>', 'https://cdn.test/new?id=7', 720)
  expect(downloadChoices(v, 'site.test')).toEqual([{ label: '720p', url: 'https://cdn.test/new?id=7' }])
})

test('says why a video cannot be saved', () => {
  const plain = 'https://cdn.test/a.mp4'
  expect(downloadChoices(video('<video></video>', plain), 'www.youtube.com')).toMatch(/YouTube/)
  expect(downloadChoices(video('<video></video>', 'https://r1.googlevideo.com/x'), 'site.test')).toMatch(/YouTube/)
  expect(downloadChoices(video('<video></video>', 'blob:https://site.test/1'), 'site.test')).toMatch(/pieces/)
  expect(downloadChoices(video('<video></video>', 'https://cdn.test/a.m3u8'), 'site.test')).toMatch(/pieces/)
  expect(downloadChoices(video('<video></video>', ''), 'site.test')).toMatch(/no video file/i)
  const locked = video('<video></video>', plain)
  Object.defineProperty(locked, 'mediaKeys', { value: {} })
  expect(downloadChoices(locked, 'site.test')).toMatch(/copy protection/)
  expect(downloadChoices(video('<video></video>', plain), 'notyoutube.com')).toHaveLength(1)
})

test('cleanName makes a safe file name', () => {
  expect(cleanName('../My: "clip" / part 1? ', 'webm')).toBe('My clip part 1.webm')
  expect(cleanName('...', 'mp4')).toBe('video.mp4')
  expect(cleanName('x'.repeat(300), 'mp4')!.length).toBeLessThan(130)
  // unknown type: let Chrome use the name and type the server gives
  expect(cleanName('Clip', '')).toBeUndefined()
})

const item = (o: object) => ({ state: 'in_progress', bytesReceived: 0, mime: '', ...o })
let downloads: Record<string, ReturnType<typeof vi.fn>>
beforeEach(() => {
  downloads = { download: vi.fn(async () => 5), search: vi.fn(async () => [item({ bytesReceived: 10, mime: 'video/mp4' })]), cancel: vi.fn(async () => {}) }
  ;(globalThis as any).chrome = { downloads, runtime: { getURL: (p: string) => `chrome-extension://me/${p}` } }
})

test('saveVideo starts the download and reports success', async () => {
  expect(await saveVideo('https://cdn.test/a.mp4', 'Clip')).toBe('')
  expect(downloads.download).toHaveBeenCalledWith({ url: 'https://cdn.test/a.mp4', filename: 'Clip.mp4' })
})

test('saveVideo saves a part cut by PinSpin itself', async () => {
  expect(await saveVideo('blob:chrome-extension://me/1', 'Clip 0.05-0.10', 'mp4')).toBe('')
  expect(downloads.download).toHaveBeenCalledWith({ url: 'blob:chrome-extension://me/1', filename: 'Clip 0.05-0.10.mp4' })
})

test('saveVideo refuses anything but a web address', async () => {
  for (const url of ['blob:https://site.test/1', 'file:///etc/passwd', 'data:text/html,x', 'nonsense']) expect(await saveVideo(url, 'x')).not.toBe('')
  expect(downloads.download).not.toHaveBeenCalled()
})

test('saveVideo reports a refused file and cancels a web page sent instead of a video', async () => {
  downloads.search.mockResolvedValue([item({ state: 'interrupted', error: 'SERVER_FORBIDDEN' })])
  expect(await saveVideo('https://cdn.test/a.mp4', 'x')).toMatch(/site refused/i)
  downloads.search.mockResolvedValue([item({ bytesReceived: 10, mime: 'text/html' })])
  expect(await saveVideo('https://cdn.test/a.mp4', 'x')).toMatch(/web page/)
  expect(downloads.cancel).toHaveBeenCalledWith(5)
})
