import { type Angle, rotate, rotatedBox } from './layout'
import { takeVideo } from './videoHost'

// shortcut: temporary page button for the Task 1 risk test; Task 2 replaces it with per-video Float buttons.
const btn = document.createElement('button')
btn.textContent = 'Float first video'
btn.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:2147483647'
btn.onclick = () => {
  const video = document.querySelector('video')
  if (video) void float(video)
}
document.documentElement.append(btn)

async function float(video: HTMLVideoElement) {
  const pip = await documentPictureInPicture.requestWindow({ width: 480, height: 270 })
  const wasPlaying = !video.paused
  pip.document.body.style.cssText = 'margin:0;background:#000;overflow:hidden'
  const restore = takeVideo(video, pip.document.body)
  video.style.cssText = 'position:absolute;left:50%;top:50%;object-fit:contain;margin:0;max-width:none;max-height:none'

  let angle: Angle = 0
  const fit = () => {
    const box = rotatedBox(angle, pip.innerWidth, pip.innerHeight)
    video.style.width = box.width + 'px'
    video.style.height = box.height + 'px'
    video.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`
  }
  fit()
  if (wasPlaying) video.play().catch(() => {})

  pip.addEventListener('resize', fit)
  pip.document.addEventListener('keydown', e => {
    if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      angle = rotate(angle, e.shiftKey ? -90 : 90)
      fit()
    }
  })
  pip.addEventListener('pagehide', () => {
    const playing = !video.paused
    restore()
    if (playing && video.isConnected) video.play().catch(() => {})
  }, { once: true })
}
