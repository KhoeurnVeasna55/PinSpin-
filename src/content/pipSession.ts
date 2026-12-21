import css from './pip.css?inline'
import { type Angle, rotate, rotatedBox } from './layout'
import { takeVideo } from './videoHost'

export interface PipSession {
  window: Window
  main: HTMLVideoElement
  rotate(step: 90 | -90): void
  close(): void
}

let current: PipSession | null = null

export async function openSession(video: HTMLVideoElement): Promise<PipSession> {
  // One window at a time: the first video goes home before the new one moves.
  current?.close()
  // Must be the first await so the click's user activation is still valid.
  const pip = await documentPictureInPicture.requestWindow({ width: 480, height: 270 })
  const doc = pip.document
  const wasPlaying = !video.paused

  const style = doc.createElement('style')
  style.textContent = css
  doc.head.append(style)
  doc.body.innerHTML = `<div id="bar" role="toolbar" aria-label="Video controls">
    <button id="play" aria-label="Play or pause"></button>
    <button id="left" aria-label="Rotate left" title="Rotate left (Shift+R)">⟲</button>
    <button id="right" aria-label="Rotate right" title="Rotate right (R)">⟳</button>
  </div>`

  const restore = takeVideo(video, doc.body)
  video.removeAttribute('style')
  video.removeAttribute('controls')
  video.classList.add('main')

  let angle: Angle = 0
  let closed = false
  const fit = () => {
    const box = rotatedBox(angle, pip.innerWidth, pip.innerHeight)
    video.style.width = box.width + 'px'
    video.style.height = box.height + 'px'
    video.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`
  }
  const playBtn = doc.getElementById('play')!
  const showPlay = () => { playBtn.textContent = video.paused ? '▶' : '❚❚' }

  const session: PipSession = {
    window: pip,
    main: video,
    rotate(step) { angle = rotate(angle, step); fit() },
    close() {
      if (closed) return
      closed = true
      if (current === session) current = null
      video.classList.remove('main')
      video.removeEventListener('play', showPlay)
      video.removeEventListener('pause', showPlay)
      const playing = !video.paused
      restore()
      if (playing && video.isConnected) video.play().catch(() => {})
      pip.close()
    },
  }

  fit()
  showPlay()
  if (wasPlaying) video.play().catch(() => {})
  video.addEventListener('play', showPlay)
  video.addEventListener('pause', showPlay)
  playBtn.onclick = () => { video.paused ? video.play().catch(() => {}) : video.pause() }
  doc.getElementById('left')!.onclick = () => session.rotate(-90)
  doc.getElementById('right')!.onclick = () => session.rotate(90)
  pip.addEventListener('resize', fit)
  doc.addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) session.rotate(e.shiftKey ? -90 : 90)
  })
  pip.addEventListener('pagehide', () => session.close(), { once: true })

  current = session
  return session
}
