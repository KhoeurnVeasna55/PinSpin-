import type { DownloadMessage, TrimReadyMessage } from '../shared/messages'
import { saveVideo } from './save'

const CUTTER = 'src/offscreen/index.html'
let opening: Promise<void> | null = null

// Chrome allows one hidden page at a time, so reuse it when it is already open.
async function openCutter() {
  if ((await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType] })).length) return
  await chrome.offscreen.createDocument({
    url: CUTTER, reasons: ['BLOBS' as chrome.offscreen.Reason], justification: 'Cut the chosen part out of a video and save it',
  })
}

// Pages can't use chrome.downloads or chrome.offscreen, so they ask here.
chrome.runtime.onMessage.addListener((msg: DownloadMessage | TrimReadyMessage, _sender, reply) => {
  if (msg.type === 'download') void saveVideo(msg.url, msg.title, msg.fileType).then(reply)
  else if (msg.type === 'trim-ready') {
    opening ??= openCutter().finally(() => { opening = null })
    opening.then(() => reply(''), () => reply('Chrome could not start the video cutter.'))
  } else return
  return true // the answer comes later
})
