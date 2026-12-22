import { beforeEach, expect, test, vi } from 'vitest'
import { initPopup } from '../src/popup/popup'

let store: Record<string, unknown>
let sent: unknown[]
let listReply: unknown

function fakeChrome(fail = false) {
  ;(globalThis as any).chrome = {
    storage: { local: {
      get: async (keys: Record<string, unknown>) => ({ ...keys, ...store }),
      set: async (items: Record<string, unknown>) => { Object.assign(store, items) },
    } },
    runtime: { getURL: (p: string) => `chrome-extension://id/${p}` },
    tabs: {
      create: vi.fn(async () => {}),
      query: async () => [{ id: 7 }],
      sendMessage: async (_id: number, msg: unknown) => {
        sent.push(msg)
        if (fail) throw new Error('Could not establish connection')
        return (msg as any).type === 'list' ? listReply : undefined
      },
    },
  }
}

beforeEach(() => {
  store = {}
  sent = []
  listReply = { host: 'www.youtube.com', supported: true, videos: [{ index: 0, label: 'Trailer', playing: true }, { index: 2, label: 'Clip', playing: false }] }
  document.body.innerHTML = `
    <span id="site"></span><input id="enabled" type="checkbox">
    <ul id="videos"></ul><p id="status"></p>
    <input id="rotateKey"><input id="width" type="number"><input id="height" type="number"><input id="skipSeconds" type="number"><input id="remember" type="checkbox"><button id="pin"></button><span id="saved"></span>`
  window.close = vi.fn()
  fakeChrome()
})

test('shows the site, its switch and its videos', async () => {
  await initPopup(document)
  expect(document.getElementById('site')!.textContent).toBe('www.youtube.com')
  expect((document.getElementById('enabled') as HTMLInputElement).checked).toBe(true)
  expect([...document.querySelectorAll('#videos button')].map(b => b.textContent)).toEqual(['Trailer (playing)', 'Clip'])
})

test('clicking a video asks the page to show it and closes the popup', async () => {
  await initPopup(document)
  ;(document.querySelectorAll('#videos button')[1] as HTMLButtonElement).click()
  expect(sent).toContainEqual({ type: 'show', index: 2 })
  expect(window.close).toHaveBeenCalled()
})

test('turning the switch off saves the site as disabled', async () => {
  await initPopup(document)
  const sw = document.getElementById('enabled') as HTMLInputElement
  sw.checked = false
  sw.dispatchEvent(new Event('change'))
  await new Promise(r => setTimeout(r))
  expect(store.disabledSites).toEqual(['www.youtube.com'])
})

test('settings fields load and save', async () => {
  store = { rotateKey: 'e', width: 640 }
  await initPopup(document)
  const key = document.getElementById('rotateKey') as HTMLInputElement
  expect(key.value).toBe('E')
  expect((document.getElementById('width') as HTMLInputElement).value).toBe('640')
  key.value = 'q'
  key.dispatchEvent(new Event('change'))
  await new Promise(r => setTimeout(r))
  expect(store.rotateKey).toBe('q')
})

test('a page PinSpin cannot reach shows a hint instead of videos', async () => {
  fakeChrome(true)
  await initPopup(document)
  expect(document.getElementById('status')!.textContent).toMatch(/reload/i)
  expect((document.getElementById('enabled') as HTMLInputElement).disabled).toBe(true)
})

test('skip seconds loads and saves within 1 to 60', async () => {
  store = { skipSeconds: 10 }
  await initPopup(document)
  const skip = document.getElementById('skipSeconds') as HTMLInputElement
  expect(skip.value).toBe('10')
  skip.value = '90'
  skip.dispatchEvent(new Event('change'))
  await new Promise(r => setTimeout(r))
  expect(store.skipSeconds).toBe(60)
})

test('remember switch adds and removes the rule for this site only', async () => {
  const other = { angle: 90, mirror: true, speed: 0.5 }
  store = { siteRules: { 'vimeo.com': other } }
  await initPopup(document)
  const box = document.getElementById('remember') as HTMLInputElement
  expect(box.checked).toBe(false)
  box.checked = true
  box.dispatchEvent(new Event('change'))
  await new Promise(r => setTimeout(r))
  expect(store.siteRules).toEqual({ 'vimeo.com': other, 'www.youtube.com': { angle: 0, mirror: false, speed: 1 } })
  box.checked = false
  box.dispatchEvent(new Event('change'))
  await new Promise(r => setTimeout(r))
  expect(store.siteRules).toEqual({ 'vimeo.com': other })
})

test('Live Pin opens its page, even from a page PinSpin cannot reach', async () => {
  fakeChrome(true)
  await initPopup(document)
  document.getElementById('pin')!.click()
  expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'chrome-extension://id/src/pin/index.html' })
})
