import { isBig } from './pageVideos'

// Shows one Float button over whichever big video the pointer is on.
// A live collection, so videos the site adds later are covered without an observer.
// `enabled` is checked on every move, so the popup's on/off switch takes effect at once.
export function watchVideos(onFloat: (v: HTMLVideoElement) => void, enabled: () => boolean = () => true) {
  const videos = document.getElementsByTagName('video')
  const btn = document.createElement('button')
  btn.textContent = 'Float'
  btn.setAttribute('aria-label', 'Float this video')
  btn.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none;padding:4px 10px;border-radius:6px;' +
    'background:#000c;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer;border:1px solid #fff6'
  let target: HTMLVideoElement | null = null
  btn.onclick = e => {
    e.preventDefault()
    e.stopPropagation()
    btn.style.display = 'none' // the pointer moves to the floating window, so no pointermove will hide it
    if (target) onFloat(target)
  }
  document.documentElement.append(btn)

  let queued = false
  document.addEventListener('pointermove', e => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      target = null
      if (enabled()) {
        for (const v of videos) {
          const r = v.getBoundingClientRect()
          if (isBig(v) && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            place(v)
            break
          }
        }
      }
      btn.style.display = target ? 'block' : 'none'
    })
  }, { passive: true })

  function place(v: HTMLVideoElement) {
    const r = v.getBoundingClientRect()
    target = v
    btn.style.left = r.left + 8 + 'px'
    btn.style.top = r.top + 8 + 'px'
  }

  return {
    // Used by the popup's video list: point the Float button at this video until the mouse moves.
    showOn(v: HTMLVideoElement) {
      place(v)
      btn.style.display = 'block'
      btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 400, iterations: 3 })
    },
  }
}
