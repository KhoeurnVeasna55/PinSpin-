import type { ListReply, PopupMessage } from '../shared/messages'
import { loadSettings, saveSettings, toggleSite, type Settings } from '../shared/settings'

export async function initPopup(doc: Document): Promise<void> {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T
  const site = $('site'), list = $('videos'), status = $('status'), saved = $('saved')
  const enabled = $<HTMLInputElement>('enabled')
  const key = $<HTMLInputElement>('rotateKey'), width = $<HTMLInputElement>('width'), height = $<HTMLInputElement>('height')
  const skip = $<HTMLInputElement>('skipSeconds'), remember = $<HTMLInputElement>('remember')

  let settings = await loadSettings()
  let savedTimer = 0
  const save = async (patch: Partial<Settings>) => {
    await saveSettings(patch)
    settings = { ...settings, ...patch }
    saved.textContent = 'Saved'
    clearTimeout(savedTimer)
    savedTimer = window.setTimeout(() => { saved.textContent = '' }, 1500)
  }

  // Settings
  key.value = settings.rotateKey.toUpperCase()
  width.value = String(settings.width)
  height.value = String(settings.height)
  skip.value = String(settings.skipSeconds)
  key.addEventListener('change', () => {
    const k = key.value.trim().toLowerCase()
    const ok = /^[a-z0-9]$/.test(k)
    key.value = (ok ? k : settings.rotateKey).toUpperCase()
    if (ok) void save({ rotateKey: k })
  })
  const numberField = (input: HTMLInputElement, name: 'width' | 'height' | 'skipSeconds', min: number, max: number) =>
    input.addEventListener('change', () => {
      const n = Math.round(Number(input.value))
      if (!Number.isFinite(n) || input.value === '') { input.value = String(settings[name]); return }
      const v = Math.min(max, Math.max(min, n))
      input.value = String(v)
      void save({ [name]: v })
    })
  numberField(width, 'width', 200, 1920)
  numberField(height, 'height', 120, 1080)
  numberField(skip, 'skipSeconds', 1, 60)

  $('pin').addEventListener('click', () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('src/pin/index.html') })
    window.close()
  })

  // The active tab: its site switch and its videos
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const send = (msg: PopupMessage) => chrome.tabs.sendMessage(tab.id!, msg) as Promise<ListReply | undefined>
  let reply: ListReply | undefined
  try {
    if (tab?.id != null) reply = await send({ type: 'list' })
  } catch { /* no content script: a browser page, the web store, or a tab opened before install */ }

  if (!reply) {
    site.textContent = 'This page'
    enabled.disabled = remember.disabled = true
    status.textContent = "PinSpin can't run on this page. If it's a normal website, reload it and try again."
    return
  }

  const host = reply.host
  site.textContent = host || 'This page'
  enabled.checked = !settings.disabledSites.includes(host)
  enabled.addEventListener('change', async () => {
    const fresh = await loadSettings()
    await save({ disabledSites: toggleSite(fresh.disabledSites, host, enabled.checked) })
    render()
  })

  remember.checked = host in settings.siteRules
  remember.addEventListener('change', async () => {
    const { [host]: _, ...rules } = (await loadSettings()).siteRules
    if (remember.checked) rules[host] = { angle: 0, mirror: false, speed: 1 }
    await save({ siteRules: rules })
  })

  const render = () => {
    list.replaceChildren()
    if (!reply.supported) {
      status.textContent = 'This browser cannot open floating windows. Use Chrome or Edge 116 or later.'
      return
    }
    if (!enabled.checked) { status.textContent = 'PinSpin is off on this site.'; return }
    if (!reply.videos.length) { status.textContent = 'No videos big enough to float on this page yet.'; return }
    status.textContent = ''
    for (const v of reply.videos) {
      const item = doc.createElement('li')
      const btn = doc.createElement('button')
      btn.textContent = v.playing ? `${v.label} (playing)` : v.label
      btn.addEventListener('click', () => {
        void send({ type: 'show', index: v.index }).catch(() => {})
        window.close()
      })
      item.append(btn)
      list.append(item)
    }
  }
  render()
}
