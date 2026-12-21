import css from './pip.css?inline'
import { type Angle, type Corner, nearestCorner, rotate, rotatedBox, skipTo } from './layout'
import { takeVideo } from './videoHost'
import { isBig, videoLabel } from './pageVideos'
import { DEFAULTS, type Settings, saveSettings } from '../shared/settings'

export interface PipSession {
  window: Window
  main: HTMLVideoElement
  second: HTMLVideoElement | null
  rotate(step: 90 | -90): void
  skip(dir: 1 | -1): void
  addSecond(v: HTMLVideoElement): void
  swap(): void
  close(): void
}

const SECOND_SHARE = 0.3
const GAP = 8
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
  // Built with createElement: sites like YouTube enforce Trusted Types, which blocks innerHTML.
  const el = (tag: string, attrs: Record<string, string>, text = '') => {
    const e = doc.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    e.textContent = text
    return e
  }
  const bar = el('div', { id: 'bar', role: 'toolbar', 'aria-label': 'Video controls' })
  bar.append(
    el('button', { id: 'back', 'aria-label': `Back ${prefs.skipSeconds} seconds`, title: `Back ${prefs.skipSeconds}s (←)` }, `−${prefs.skipSeconds}s`),
    el('button', { id: 'play', 'aria-label': 'Play or pause' }),
    el('button', { id: 'fwd', 'aria-label': `Forward ${prefs.skipSeconds} seconds`, title: `Forward ${prefs.skipSeconds}s (→)` }, `+${prefs.skipSeconds}s`),
    el('button', { id: 'left', 'aria-label': 'Rotate left', title: `Rotate left (Shift+${key})` }, '⟲'),
    el('button', { id: 'right', 'aria-label': 'Rotate right', title: `Rotate right (${key})` }, '⟳'),
    el('button', { id: 'add', 'aria-label': 'Add a second video', 'aria-expanded': 'false', title: 'Second video' }, '+'),
    el('button', { id: 'swap', 'aria-label': 'Swap videos', title: 'Swap videos', hidden: '' }, '⇄'),
  )
  doc.body.append(bar, el('div', { id: 'menu', role: 'menu', hidden: '' }))

  const restores = new Map<HTMLVideoElement, () => void>()
  const take = (v: HTMLVideoElement) => {
    const playing = !v.paused
    restores.set(v, takeVideo(v, doc.body))
    v.removeAttribute('style')
    v.removeAttribute('controls')
    v.removeAttribute('class')
    if (playing) v.play().catch(() => {})
  }
  const giveBack = (v: HTMLVideoElement) => {
    const playing = !v.paused
    restores.get(v)?.()
    restores.delete(v)
    if (playing && v.isConnected) v.play().catch(() => {})
  }

  let angle: Angle = 0
  let corner: Corner = 'br'
  let closed = false
  let drag: { x: number; y: number } | null = null
  const playBtn = doc.getElementById('play')!
  const swapBtn = doc.getElementById('swap')!
  const menu = doc.getElementById('menu')!
  const addBtn = doc.getElementById('add')!

  // Geometry lives in a stylesheet with !important: players such as YouTube keep writing
  // inline width/height/left/top onto their video, and that must not move it in this window.
  const layout = () => {
    if (closed) return
    const { main, second } = session
    const box = rotatedBox(angle, pip.innerWidth, pip.innerHeight)
    main.className = 'main'
    let rules = `.main{width:${box.width}px!important;height:${box.height}px!important;left:50%!important;top:50%!important;` +
      `right:auto!important;bottom:auto!important;transform:translate(-50%, -50%) rotate(${angle}deg)!important}`
    swapBtn.hidden = !second
    if (second) {
      const w = Math.round(pip.innerWidth * SECOND_SHARE)
      const ratio = second.videoWidth && second.videoHeight ? second.videoHeight / second.videoWidth : 9 / 16
      const h = Math.round(w * ratio)
      second.className = 'second'
      const pos = drag
        ? `left:${drag.x}px!important;top:${drag.y}px!important;right:auto!important;bottom:auto!important`
        : `${corner[0] === 't' ? 'top' : 'bottom'}:${GAP}px!important;${corner[0] === 't' ? 'bottom' : 'top'}:auto!important;` +
          `${corner[1] === 'l' ? 'left' : 'right'}:${GAP}px!important;${corner[1] === 'l' ? 'right' : 'left'}:auto!important`
      rules += `.second{width:${w}px!important;height:${h}px!important;transform:none!important;${pos}}`
    }
    geo.textContent = rules
  }
  const showPlay = () => { playBtn.textContent = session.main.paused ? '▶' : '❚❚' }

  const session: PipSession = {
    window: pip,
    main: video,
    second: null,
    rotate(step) { angle = rotate(angle, step); layout() },
    skip(dir) {
      const m = session.main
      m.currentTime = skipTo(m.currentTime, dir * prefs.skipSeconds, m.duration)
    },
    addSecond(v) {
      if (v === session.main || v === session.second) return
      if (session.second) giveBack(session.second)
      take(v)
      session.second = v
      corner = 'br'
      layout()
    },
    swap() {
      if (!session.second) return
      ;[session.main, session.second] = [session.second, session.main]
      layout()
      showPlay()
    },
    close() {
      if (closed) return
      closed = true
      if (current === session) current = null
      if (session.second) giveBack(session.second)
      giveBack(session.main)
      pip.close()
    },
  }

  take(video)
  layout()
  showPlay()

  // Media events don't bubble, so listen in the capture phase for whichever video is main.
  doc.addEventListener('play', showPlay, true)
  doc.addEventListener('pause', showPlay, true)
  doc.addEventListener('loadedmetadata', layout, true)
  playBtn.onclick = () => { const m = session.main; m.paused ? m.play().catch(() => {}) : m.pause() }
  doc.getElementById('back')!.onclick = () => session.skip(-1)
  doc.getElementById('fwd')!.onclick = () => session.skip(1)
  doc.getElementById('left')!.onclick = () => session.rotate(-90)
  doc.getElementById('right')!.onclick = () => session.rotate(90)
  swapBtn.onclick = () => session.swap()
  addBtn.onclick = () => {
    if (!menu.hidden) { menu.hidden = true; addBtn.setAttribute('aria-expanded', 'false'); return }
    // Videos still on the page; the ones in this window already left it.
    const others = [...document.getElementsByTagName('video')].filter(isBig)
    menu.replaceChildren()
    if (!others.length) menu.append(Object.assign(doc.createElement('p'), { textContent: 'No other videos on this page' }))
    others.forEach((v, i) => {
      const item = doc.createElement('button')
      item.setAttribute('role', 'menuitem')
      const label = videoLabel(v, i + 1)
      item.textContent = v.videoWidth ? `${label} (${v.videoWidth}×${v.videoHeight})` : label
      item.onclick = () => { menu.hidden = true; addBtn.setAttribute('aria-expanded', 'false'); session.addSecond(v) }
      menu.append(item)
    })
    menu.hidden = false
    addBtn.setAttribute('aria-expanded', 'true')
  }

  // Drag the second video anywhere, then snap it to the nearest corner.
  doc.addEventListener('pointerdown', e => {
    const s = session.second
    if (!s || e.target !== s) return
    e.preventDefault()
    s.setPointerCapture(e.pointerId)
    const r = s.getBoundingClientRect()
    const dx = e.clientX - r.left, dy = e.clientY - r.top
    // One controller per drag, so no handler is left on the video when it goes back to the page.
    const ac = new AbortController()
    s.addEventListener('pointermove', m => { drag = { x: m.clientX - dx, y: m.clientY - dy }; layout() }, { signal: ac.signal })
    const up = () => {
      ac.abort()
      drag = null
      const b = s.getBoundingClientRect()
      corner = nearestCorner(b.left + b.width / 2, b.top + b.height / 2, pip.innerWidth, pip.innerHeight)
      layout()
    }
    s.addEventListener('pointerup', up, { signal: ac.signal })
    s.addEventListener('pointercancel', up, { signal: ac.signal })
  })

  let saveTimer = 0
  pip.addEventListener('resize', () => {
    layout()
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => {
      prefs.width = pip.innerWidth
      prefs.height = pip.innerHeight
      saveSettings({ width: prefs.width, height: prefs.height }).catch(() => {})
    }, 500)
  })
  doc.addEventListener('keydown', e => {
    if (e.key.toLowerCase() === prefs.rotateKey.toLowerCase() && !e.ctrlKey && !e.metaKey && !e.altKey) session.rotate(e.shiftKey ? -90 : 90)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); session.skip(e.key === 'ArrowLeft' ? -1 : 1) }
    if (e.key === 'Escape') { menu.hidden = true; addBtn.setAttribute('aria-expanded', 'false') }
  })
  pip.addEventListener('pagehide', () => session.close(), { once: true })

  current = session
  return session
}
