import { watchVideos } from './floatButton'
import { openSession } from './pipSession'

if ('documentPictureInPicture' in window) {
  watchVideos(video => { void openSession(video) })
}
