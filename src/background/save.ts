import { fileType } from '../shared/fileType'

// Page titles can hold characters that file names can't. Undefined lets Chrome pick the name.
export function cleanName(title: string, type: string): string | undefined {
  if (!type) return
  const name = title.replace(/[\\/:*?"<>|~%\p{C}]/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').slice(0, 100).replace(/[. ]+$/, '')
  return `${name || 'video'}.${type}`
}

// Starts the download and waits briefly for the site's answer. Returns '' or what went wrong.
export async function saveVideo(url: string, title: string, type?: string): Promise<string> {
  const ours = url.startsWith(`blob:${chrome.runtime.getURL('').replace(/\/$/, '')}/`) // a part PinSpin cut
  if (!ours && (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol))) return 'This video has no normal web address.'
  try {
    const filename = cleanName(title, type ?? fileType(url))
    const id = await chrome.downloads.download({ url, ...(filename && { filename }) })
    for (let i = 0; i < 20; i++) {
      const [item] = await chrome.downloads.search({ id })
      if (item?.error?.startsWith('USER_')) return 'Download cancelled.'
      if (item?.error?.startsWith('SERVER_')) return 'The site refused to give the file.'
      if (item?.error) return `Chrome could not save it (${item.error}).`
      if (item?.mime.startsWith('text/html')) {
        await chrome.downloads.cancel(id)
        return 'The site sent a web page instead of the video.'
      }
      if (!item || item.bytesReceived > 0 || item.state === 'complete') break
      await new Promise(r => setTimeout(r, 200))
    }
    return ''
  } catch {
    return 'Chrome could not start the download.'
  }
}
