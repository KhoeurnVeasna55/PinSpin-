import css from './pip.css?inline'
import { type Angle, formatTime, rotate, rotatedBox, skipTo } from './layout'
import { takeVideo } from './videoHost'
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

export function openSession(video: HTMLVideoElement): Promise<PipSession> {
  // A second click while the window is still opening would race the first session.
  if (opening) return opening
  opening = start(video).finally(() => { opening = null })
  return opening
}

async function start(video: HTMLVideoElement): Promise<PipSession> {
  // One window at a time: the first video goes home before the new one moves.
  current?.close()
  // Must be the first await so the click's user activation is still valid.
  const pip = await documentPictureInPicture.requestWindow({ width: prefs.width, height: prefs.height })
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
  const backBtn = el('button', { id: 'back', 'aria-label': `Back ${secs} seconds`, title: `Back ${secs}s (←)` }, `−${secs}s`)
  const playBtn = el('button', { id: 'play', 'aria-label': 'Play or pause' })
  const fwdBtn = el('button', { id: 'fwd', 'aria-label': `Forward ${secs} seconds`, title: `Forward ${secs}s (→)` }, `+${secs}s`)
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
  const timeEl = el('span', { id: 'time' })
  const bar = el('div', { id: 'bar', role: 'toolbar', 'aria-label': 'Video controls' })
  bar.append(backBtn, playBtn, fwdBtn, timeEl, rotBtn)
  const seek = el('div', { id: 'seek', role: 'slider', 'aria-label': 'Seek', 'aria-valuemin': '0', tabindex: '0' })
  const fill = el('div', { id: 'fill' })
  seek.append(fill)
  doc.body.append(bar, seek)

  const playing = !video.paused
  const restore = takeVideo(video, doc.body)
  video.removeAttribute('style')
  video.removeAttribute('controls')
  video.className = 'main'
  if (playing) video.play().catch(() => {})

  let angle: Angle = 0
  let closed = false

  // Geometry lives in a stylesheet with !important: players such as YouTube keep writing
  // inline width/height/left/top onto their video, and that must not move it in this window.
  const layout = () => {
    if (closed) return
    const box = rotatedBox(angle, pip.innerWidth, pip.innerHeight)
    geo.textContent = `.main{width:${box.width}px!important;height:${box.height}px!important;left:50%!important;top:50%!important;` +
      `right:auto!important;bottom:auto!important;transform:translate(-50%, -50%) rotate(${angle}deg)!important}`
  }
  const showPlay = () => { playBtn.textContent = video.paused ? '▶' : '❚❚' }
  const showTime = () => {
    const d = video.duration, t = video.currentTime
    const live = d === Infinity
    timeEl.textContent = live ? 'LIVE' : `${formatTime(t)} / ${formatTime(d)}`
    fill.style.width = `${Number.isFinite(d) && d > 0 ? Math.min(1, t / d) * 100 : 0}%`
    seek.hidden = live
    seek.setAttribute('aria-valuemax', String(Number.isFinite(d) ? Math.round(d) : 0))
    seek.setAttribute('aria-valuenow', String(Math.round(t)))
    seek.setAttribute('aria-valuetext', timeEl.textContent)
  }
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
    },
    skip(dir) { video.currentTime = skipTo(video.currentTime, dir * prefs.skipSeconds, video.duration) },
    close() {
      if (closed) return
      closed = true
      if (current === session) current = null
      videoEvents.abort()
      const playing = !video.paused
      restore()
      if (playing && video.isConnected) video.play().catch(() => {})
      pip.close()
    },
  }

  layout()
  showPlay()
  showTime()

  const on = { signal: videoEvents.signal }
  video.addEventListener('play', showPlay, on)
  video.addEventListener('pause', showPlay, on)
  for (const type of ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked']) video.addEventListener(type, showTime, on)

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
  rotBtn.onclick = e => session.rotate(e.shiftKey ? -90 : 90)

  let saveTimer = 0
  pip.addEventListener('resize', () => {
    layout()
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
    if (e.key.toLowerCase() === prefs.rotateKey.toLowerCase() && !e.ctrlKey && !e.metaKey && !e.altKey) session.rotate(e.shiftKey ? -90 : 90)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); session.skip(e.key === 'ArrowLeft' ? -1 : 1) }
  })
  pip.addEventListener('pagehide', () => session.close(), { once: true })

  current = session
  return session
}
