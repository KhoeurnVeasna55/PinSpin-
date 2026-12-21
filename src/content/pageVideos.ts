import type { ListReply, PopupMessage } from '../shared/messages'

export const MIN_W = 200
export const MIN_H = 120

export function isBig(v: HTMLVideoElement): boolean {
  const r = v.getBoundingClientRect()
  return r.width >= MIN_W && r.height >= MIN_H
}

export function videoLabel(v: HTMLVideoElement, n: number): string {
  return v.getAttribute('aria-label') || v.title || `Video ${n}`
}

// `index` is the video's position among all <video> elements, so the popup can point back at it.
export function listVideos() {
  return [...document.getElementsByTagName('video')]
    .map((v, index) => ({ v, index }))
    .filter(({ v }) => isBig(v))
    .map(({ v, index }, n) => ({ index, label: videoLabel(v, n + 1), playing: !v.paused }))
}

export function handleMessage(msg: PopupMessage, showOn: (v: HTMLVideoElement) => void, supported: boolean): ListReply | undefined {
  if (msg.type === 'list') return { host: location.hostname, supported, videos: listVideos() }
  const v = document.getElementsByTagName('video')[msg.index]
  if (!v) return
  v.scrollIntoView({ block: 'center' })
  showOn(v)
}
