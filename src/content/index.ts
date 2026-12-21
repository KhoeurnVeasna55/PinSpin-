import { loadSettings } from '../shared/settings'
import type { PopupMessage } from '../shared/messages'
import { watchVideos } from './floatButton'
import { handleMessage } from './pageVideos'
import { openSession, prefs } from './pipSession'

const supported = 'documentPictureInPicture' in window
const refresh = () => loadSettings().then(s => Object.assign(prefs, s)).catch(() => {})
refresh()
// The popup saves settings while this page is open; pick them up straight away.
chrome.storage.onChanged.addListener(refresh)

const enabled = () => !prefs.disabledSites.includes(location.hostname)
const floatBtn = supported ? watchVideos(video => { void openSession(video) }, enabled) : null

chrome.runtime.onMessage.addListener((msg: PopupMessage, _sender, reply) => {
  reply(handleMessage(msg, v => floatBtn?.showOn(v), supported))
})
