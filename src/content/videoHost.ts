// Moves the real video element into `into` and returns a function that puts it back
// exactly: same spot, same inline style, classes and controls.
export function takeVideo(video: HTMLVideoElement, into: HTMLElement): () => void {
  const placeholder = document.createComment('float-video')
  const style = video.getAttribute('style')
  const cls = video.getAttribute('class')
  const controls = video.hasAttribute('controls')
  video.replaceWith(placeholder)
  into.append(video)

  return () => {
    if (style === null) video.removeAttribute('style')
    else video.setAttribute('style', style)
    if (cls === null) video.removeAttribute('class')
    else video.setAttribute('class', cls)
    video.toggleAttribute('controls', controls)
    // The site may have replaced the page meanwhile (YouTube next video): then just drop it.
    if (placeholder.isConnected) placeholder.replaceWith(video)
    else video.remove()
  }
}
