import css from './pip.css?inline'
import { type Angle, formatTime, nextSpeed, rotate, rotatedBox, skipTo } from './layout'
import { type Choice, downloadChoices } from './downloads'
import { takeVideo } from './videoHost'
import type { DownloadMessage, TrimReadyMessage, TrimReply, TrimRequest } from '../shared/messages'
import { DEFAULTS, type Settings, saveSettings } from '../shared/settings'

export interface PipSession {
  window: Window
  main: HTMLVideoElement
  rotate(step: 90 | -90): void
  skip(dir: 1 | -1): void
  close(): void
}

let current: PipSession | null = null

// Filled once at startup by index.ts, so opening a window never waits on storage.
export const prefs: Settings = { ...DEFAULTS }

let opening: Promise<PipSession> | null = null

// Live Pin: a screen capture, cropped, in a window shaped like the picked part.
export interface Pin { width: number; height: number; crop: string }

export function openSession(video: HTMLVideoElement, pin?: Pin): Promise<PipSession> {
  // A second click while the window is still opening would race the first session.
  if (opening) return opening
  opening = start(video, pin).finally(() => { opening = null })
  return opening
}

async function start(video: HTMLVideoElement, pin?: Pin): Promise<PipSession> {
  // One window at a time: the first video goes home before the new one moves.
  current?.close()
  const rule = prefs.siteRules[location.hostname]
  let angle: Angle = rule?.angle ?? 0
  let mirror = rule?.mirror ?? false
  // Must be the first await so the click's user activation is still valid.
  const pip = await documentPictureInPicture.requestWindow(
    pin ? { width: pin.width, height: pin.height } : rotatedBox(angle, prefs.width, prefs.height))
  const doc = pip.document

  const style = doc.createElement('style')
  style.textContent = css
  doc.head.append(style)
  const geo = doc.createElement('style')
  doc.head.append(geo)
  const key = prefs.rotateKey.toUpperCase()
  const secs = prefs.skipSeconds
  // Built with createElement: sites like YouTube enforce Trusted Types, which blocks innerHTML.
  const el = (tag: string, attrs: Record<string, string>, text = '') => {
    const e = doc.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    e.textContent = text
    return e
  }
  const backBtn = el('button', { id: 'back', 'aria-label': `Back ${secs} seconds`, title: `Back ${secs}s (←)` }, '«')
  const playBtn = el('button', { id: 'play', 'aria-label': 'Play or pause' })
  const fwdBtn = el('button', { id: 'fwd', 'aria-label': `Forward ${secs} seconds`, title: `Forward ${secs}s (→)` }, '»')
  const rotBtn = el('button', { id: 'rotate', 'aria-label': 'Rotate', title: `Rotate (${key}) · Shift+click or Shift+${key} turns back` })
  const icon = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '14', height: '14', fill: 'none', stroke: 'currentColor',
    'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) icon.setAttribute(k, v)
  for (const d of ['M20 12a8 8 0 1 1-2.34-5.66', 'M20 4v5h-5']) {
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    icon.append(path)
  }
  rotBtn.append(icon)
  const mirrorBtn = el('button', { id: 'mirror', 'aria-label': 'Mirror', title: 'Mirror (M)' }, '⇋')
  const speedBtn = el('button', { id: 'speed', title: 'Speed · Shift+click goes slower' })
  const loopBtn = el('button', { id: 'loop' })
  const downloadBtn = el('button', { id: 'download', 'aria-label': 'Download', title: 'Download' }, '⬇') as HTMLButtonElement
  const save = el('div', { id: 'save', role: 'status' })
  save.hidden = true
  const timeEl = el('span', { id: 'time' })
  const moreBtn = el('button', { id: 'more', 'aria-label': 'More controls', title: 'More controls', 'aria-controls': 'menu' }, '☰')
  const menu = el('div', { id: 'menu', role: 'group', 'aria-label': 'More controls' })
  menu.append(timeEl, rotBtn, mirrorBtn, speedBtn, loopBtn, downloadBtn, save)
  const showMenu = (open: boolean) => { menu.hidden = !open; save.hidden = true; moreBtn.setAttribute('aria-expanded', String(open)) }
  showMenu(false)
  const bar = el('div', { id: 'bar', role: 'toolbar', 'aria-label': 'Video controls' })
  bar.append(backBtn, playBtn, fwdBtn, moreBtn, menu)
  const seek = el('div', { id: 'seek', role: 'slider', 'aria-label': 'Seek', 'aria-valuemin': '0', tabindex: '0' })
  const fill = el('div', { id: 'fill' })
  const region = el('div', { id: 'region' })
  seek.append(region, fill)
  doc.body.append(bar, seek)

  const playing = !video.paused
  const restore = takeVideo(video, doc.body)
  video.removeAttribute('style')
  video.removeAttribute('controls')
  video.className = 'main'
  if (playing) video.play().catch(() => {})

  // defaultPlaybackRate too, so the speed survives the site loading its next video.
  const setSpeed = (rate: number, fallback = rate) => { video.defaultPlaybackRate = fallback; video.playbackRate = rate }
  const pageSpeed = [video.playbackRate, video.defaultPlaybackRate] as const
  if (rule) setSpeed(rule.speed)

  let loop: { a: number; b: number | null } | null = null
  let closed = false

  // Geometry lives in a stylesheet with !important: players such as YouTube keep writing
  // inline width/height/left/top onto their video, and that must not move it in this window.
  const layout = () => {
    if (closed) return
    let box = rotatedBox(angle, pip.innerWidth, pip.innerHeight)
    if (pin) {
      // Exactly the picked part's shape: with spare room, Chrome paints the screen around the crop into it.
      const k = Math.min(box.width / pin.width, box.height / pin.height)
      box = { width: pin.width * k, height: pin.height * k }
    }
    geo.textContent = `.main{width:${box.width}px!important;height:${box.height}px!important;left:50%!important;top:50%!important;` +
      `right:auto!important;bottom:auto!important;transform:translate(-50%, -50%) rotate(${angle}deg)${mirror ? ' scaleX(-1)' : ''}!important;${pin ? `object-view-box:${pin.crop}` : ''}}`
    mirrorBtn.setAttribute('aria-pressed', String(mirror))
  }
  const showPlay = () => { playBtn.textContent = video.paused ? '▶' : '❚❚' }
  const showTime = () => {
    const d = video.duration, t = video.currentTime
    const live = !!pin || d === Infinity
    timeEl.textContent = live ? 'LIVE' : `${formatTime(t)} / ${formatTime(d)}`
    fill.style.width = `${Number.isFinite(d) && d > 0 ? Math.min(1, t / d) * 100 : 0}%`
    seek.hidden = live
    seek.setAttribute('aria-valuemax', String(Number.isFinite(d) ? Math.round(d) : 0))
    seek.setAttribute('aria-valuenow', String(Math.round(t)))
    seek.setAttribute('aria-valuetext', timeEl.textContent)
  }
  const showSpeed = () => {
    speedBtn.textContent = `${video.playbackRate}×`
    speedBtn.setAttribute('aria-label', `Speed ${video.playbackRate}`)
  }
  const showLoop = () => {
    const [text, title] = !loop ? ['A–B', 'Loop a part: click at its start']
      : loop.b === null ? ['A…', 'Now click at the end of the part'] : ['A–B ✕', 'Stop looping']
    loopBtn.textContent = text
    loopBtn.title = title
    loopBtn.setAttribute('aria-label', title)
    loopBtn.setAttribute('aria-pressed', String(!!loop))
    const d = video.duration
    loopBtn.hidden = !!pin || d === Infinity
    region.hidden = !loop || !(d > 0)
    if (loop) {
      region.style.left = `${(loop.a / d) * 100}%`
      region.style.width = `${(((loop.b ?? loop.a) - loop.a) / d) * 100}%`
    }
  }
  const markLoop = () => {
    const t = video.currentTime
    if (!loop) loop = { a: t, b: null }
    else if (loop.b !== null) loop = null
    else if (Math.abs(t - loop.a) >= 0.5) { // closer than that would only stutter
      loop = { a: Math.min(t, loop.a), b: Math.max(t, loop.a) }
      video.currentTime = loop.a
    }
    showLoop()
  }
  const keepLoop = () => { if (loop && loop.b !== null && video.currentTime >= loop.b) video.currentTime = loop.a }
  // Only sites switched on in the popup are remembered.
  const remember = () => {
    if (!prefs.siteRules[location.hostname]) return
    prefs.siteRules = { ...prefs.siteRules, [location.hostname]: { angle, mirror, speed: video.playbackRate } }
    saveSettings({ siteRules: prefs.siteRules }).catch(() => {})
  }
  const flip = () => { mirror = !mirror; layout(); remember() }
  // A screen capture has no timeline.
  if (pin) for (const e of [backBtn, fwdBtn, timeEl, speedBtn, downloadBtn]) e.hidden = true
  // Listeners on the video go away on close, since the video goes back to the page.
  const videoEvents = new AbortController()

  const session: PipSession = {
    window: pip,
    main: video,
    rotate(step) {
      angle = rotate(angle, step)
      layout()
      // Every quarter turn flips the shape, so turn the window too. Needs a click or key press;
      // if the browser refuses, the video still fits inside the old window.
      try { pip.resizeBy(pip.innerHeight - pip.innerWidth, pip.innerWidth - pip.innerHeight) } catch {}
      remember()
    },
    skip(dir) { video.currentTime = skipTo(video.currentTime, dir * prefs.skipSeconds, video.duration) },
    close() {
      if (closed) return
      closed = true
      if (current === session) current = null
      videoEvents.abort()
      setSpeed(...pageSpeed)
      const playing = !video.paused
      restore()
      if (playing && video.isConnected) video.play().catch(() => {})
      pip.close()
    },
  }

  layout()
  showPlay()
  showTime()
  showSpeed()
  showLoop()

  const on = { signal: videoEvents.signal }
  video.addEventListener('play', showPlay, on)
  video.addEventListener('pause', showPlay, on)
  for (const type of ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked']) video.addEventListener(type, showTime, on)
  video.addEventListener('ratechange', showSpeed, on)
  video.addEventListener('durationchange', showLoop, on)
  video.addEventListener('timeupdate', keepLoop, on)
  video.addEventListener('emptied', () => { loop = null; showLoop() }, on) // another video: old points mean nothing
  // A loop that reaches the very end: go again before the site's autoplay hears about it.
  video.addEventListener('ended', e => {
    if (!loop || loop.b === null) return
    e.stopImmediatePropagation()
    video.currentTime = loop.a
    video.play().catch(() => {})
  }, { ...on, capture: true })

  // Click or drag on the progress bar to jump, like YouTube.
  seek.addEventListener('pointerdown', e => {
    e.preventDefault()
    seek.setPointerCapture(e.pointerId)
    const go = (x: number) => {
      const r = seek.getBoundingClientRect(), d = video.duration
      if (!Number.isFinite(d) || !r.width) return
      video.currentTime = Math.min(1, Math.max(0, (x - r.left) / r.width)) * d
      showTime()
    }
    go(e.clientX)
    const drag = new AbortController()
    seek.addEventListener('pointermove', m => go(m.clientX), { signal: drag.signal })
    seek.addEventListener('pointerup', () => drag.abort(), { signal: drag.signal })
    seek.addEventListener('pointercancel', () => drag.abort(), { signal: drag.signal })
  })
  playBtn.onclick = () => { video.paused ? video.play().catch(() => {}) : video.pause() }
  backBtn.onclick = () => session.skip(-1)
  fwdBtn.onclick = () => session.skip(1)
  moreBtn.onclick = () => showMenu(!!menu.hidden)
  doc.addEventListener('pointerdown', e => { if (!bar.contains(e.target as Node)) showMenu(false) })
  rotBtn.onclick = e => session.rotate(e.shiftKey ? -90 : 90)
  mirrorBtn.onclick = flip
  speedBtn.onclick = e => { setSpeed(nextSpeed(video.playbackRate, e.shiftKey ? -1 : 1)); showSpeed(); remember() }
  loopBtn.onclick = markLoop
  // In a small window the menu scrolls, so bring this part into view.
  const showSave = () => { save.hidden = false; menu.scrollTop = menu.scrollHeight }
  const say = (text: string) => { save.replaceChildren(text); showSave() }
  const RELOAD = 'PinSpin was updated. Reload the page and try again.'
  const result = (problem: string) => say(problem || 'Saving to your Downloads folder.')
  const download = async ({ url }: Choice) => {
    say('Starting…')
    const msg: DownloadMessage = { type: 'download', url, title: document.title }
    try { result(await chrome.runtime.sendMessage(msg)) } catch { say(RELOAD) }
  }
  const clock = (sec: number) => formatTime(sec).replaceAll(':', '.') // file names can't hold ':'
  const downloadPart = async ({ url }: Choice, a: number, b: number) => {
    say('Starting…')
    downloadBtn.disabled = true
    const finish = (problem: string) => { downloadBtn.disabled = false; showMenu(true); result(problem) }
    try {
      const ready: TrimReadyMessage = { type: 'trim-ready' }
      const problem: string = await chrome.runtime.sendMessage(ready)
      if (problem) return finish(problem)
      const port = chrome.runtime.connect({ name: 'trim' })
      port.onMessage.addListener((r: TrimReply) => {
        if ('progress' in r) return say(`Cutting… ${Math.round(r.progress * 100)}%`)
        finish(r.done)
        port.disconnect()
      })
      port.onDisconnect.addListener(() => finish('Cutting stopped. Please try again.'))
      const request: TrimRequest = { url, a, b, title: `${document.title} ${clock(a)}-${clock(b)}` }
      port.postMessage(request)
    } catch { finish(RELOAD) }
  }
  const showChoices = (choices: Choice[], part: { a: number; b: number } | null) => {
    const button = (text: string, onclick: () => void) => {
      const b = el('button', {}, text)
      b.onclick = onclick
      return b
    }
    const qualities = choices.map(c => button(c.label, () => { void (part ? downloadPart(c, part.a, part.b) : download(c)) }))
    if (loop && loop.b !== null) {
      const marked = { a: loop.a, b: loop.b }
      const whole = button('Whole video', () => showChoices(choices, null))
      const only = button(`Only ${formatTime(marked.a)}–${formatTime(marked.b)}`, () => showChoices(choices, marked))
      whole.setAttribute('aria-pressed', String(!part))
      only.setAttribute('aria-pressed', String(!!part))
      save.replaceChildren(whole, only, el('small', {}, 'Click a quality to save:'), ...qualities)
    } else save.replaceChildren(...qualities, el('small', {}, 'To save only a part, mark it with A–B first.'))
    showSave()
  }
  downloadBtn.onclick = () => {
    if (save.querySelector('button') && !save.hidden) { save.hidden = true; return }
    const choices = downloadChoices(video, location.hostname)
    if (typeof choices === 'string') return say(choices)
    showChoices(choices, loop && loop.b !== null ? { a: loop.a, b: loop.b } : null)
  }

  let saveTimer = 0
  pip.addEventListener('resize', () => {
    layout()
    if (pin) return // its shape is the picked part, not the size wanted for videos
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => {
      // Save the unrotated shape, so the next window opens the usual way round.
      const size = rotatedBox(angle, pip.innerWidth, pip.innerHeight)
      prefs.width = size.width
      prefs.height = size.height
      saveSettings({ width: prefs.width, height: prefs.height }).catch(() => {})
    }, 500)
  })
  doc.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === prefs.rotateKey.toLowerCase()) session.rotate(e.shiftKey ? -90 : 90)
    else if (k === 'm') flip()
    else if (k === 'escape' && !menu.hidden) { showMenu(false); moreBtn.focus() }
    if (!pin && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); session.skip(e.key === 'ArrowLeft' ? -1 : 1) }
  })
  pip.addEventListener('pagehide', () => session.close(), { once: true })

  current = session
  return session
}
