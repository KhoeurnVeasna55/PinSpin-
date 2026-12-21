const MIN_W = 200
const MIN_H = 120

// Shows one Float button over whichever big video the pointer is on.
// A live collection, so videos the site adds later are covered without an observer.
export function watchVideos(onFloat: (v: HTMLVideoElement) => void): void {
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
      for (const v of videos) {
        const r = v.getBoundingClientRect()
        if (r.width >= MIN_W && r.height >= MIN_H &&
            e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          target = v
          btn.style.left = r.left + 8 + 'px'
          btn.style.top = r.top + 8 + 'px'
          break
        }
      }
      btn.style.display = target ? 'block' : 'none'
    })
  }, { passive: true })
}
