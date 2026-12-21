import { loadSettings } from '../shared/settings'
import { watchVideos } from './floatButton'
import { openSession, prefs } from './pipSession'

if ('documentPictureInPicture' in window) {
  loadSettings().then(s => Object.assign(prefs, s)).catch(() => {})
  watchVideos(video => { void openSession(video) })
}
