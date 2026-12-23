import { UrlSource } from 'mediabunny'
import type { DownloadMessage, TrimReply, TrimRequest } from '../shared/messages'
import { cut } from './cut'

// Hidden page that cuts videos: the background script has no way to hand Chrome a finished file.
let jobs = 0

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'trim') return
  const gone = new AbortController()
  port.onDisconnect.addListener(() => gone.abort()) // the page was closed
  const reply = (r: TrimReply) => { if (!gone.signal.aborted) port.postMessage(r) }
  port.onMessage.addListener(async ({ url, a, b, title }: TrimRequest) => {
    jobs++
    try {
      if (!/^https?:/.test(url)) throw new Error('Not a web address')
      const source = new UrlSource(url, { requestInit: { credentials: 'include' }, getRetryDelay: tries => tries < 2 ? 1 : null })
      const { buffer, type } = await cut(source, a, b, progress => reply({ progress }), gone.signal)
      const file = URL.createObjectURL(new Blob([buffer], { type: `video/${type}` }))
      const msg: DownloadMessage = { type: 'download', url: file, title, fileType: type }
      reply({ done: await chrome.runtime.sendMessage(msg) })
      await new Promise(r => setTimeout(r, 60_000)) // Chrome reads the file from here
      URL.revokeObjectURL(file)
    } catch {
      reply({ done: 'This part could not be cut. Try “Whole video” instead.' })
    }
    if (--jobs === 0) window.close()
  })
})
