import { fileType } from '../shared/fileType'

export interface Choice { label: string; url: string }

const YOUTUBE = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|googlevideo\.com)$/

// The files this video can be saved from, best quality first, or a sentence saying why it can't be.
export function downloadChoices(video: HTMLVideoElement, host: string): Choice[] | string {
  const src = video.currentSrc
  if (YOUTUBE.test(host) || (URL.canParse(src) && YOUTUBE.test(new URL(src).hostname))) return "YouTube doesn't allow downloads like this."
  if (video.mediaKeys) return 'This video has copy protection, so it cannot be saved.'
  if (!src) return 'There is no video file here yet. Press play, then try again.'
  if (!isFile(src)) return 'This site sends the video in small pieces, which PinSpin cannot save yet.'

  const tags = [...video.querySelectorAll('source')].map(tag => ({ tag, url: absolute(tag.getAttribute('src') ?? '') }))
  // Players often swap the file and leave old <source> tags behind; trust them only if one is playing.
  const found: { tag?: Element; url: string }[] = tags.some(t => t.url === src) ? tags.filter(t => isFile(t.url)) : [{ url: src }]
  return [...new Map(found.map(f => [f.url, f])).values()]
    .map(({ tag, url }) => {
      const named = ['label', 'size', 'res', 'title', 'data-quality'].map(a => tag?.getAttribute(a)).find(Boolean) ?? ''
      const height = Number(named.match(/\d{3,4}/)?.[0] ?? url.match(/(\d{3,4})p/)?.[1] ?? (url === src ? video.videoHeight : 0))
      const quality = height ? `${height}p` : named
      return { height, url, label: [quality, fileType(url).toUpperCase()].filter(Boolean).join(' ') || 'Video' }
    })
    .sort((a, b) => b.height - a.height)
    .map(({ label, url }) => ({ label, url }))
}

const absolute = (url: string) => URL.canParse(url, document.baseURI) ? new URL(url, document.baseURI).href : ''
const isFile = (url: string) => /^https?:/.test(url) && !/\.(m3u8|mpd)$/i.test(new URL(url).pathname)
