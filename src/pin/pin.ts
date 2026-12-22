import { cropInset, dragRect, fitLongSide, type Region } from '../content/layout'
import { openSession, prefs, type PipSession } from '../content/pipSession'
import { loadSettings } from '../shared/settings'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const hint = $('hint'), choose = $('choose'), floatBtn = $('float'), whole = $('whole'), stage = $('stage'), selection = $('selection')
const video = $<HTMLVideoElement>('live')
const WHOLE: Region = { x: 0, y: 0, w: 1, h: 1 }

let region = WHOLE
let session: PipSession | null = null

loadSettings().then(s => Object.assign(prefs, s)).catch(() => {})

function select(r: Region) {
  region = r
  const all = r === WHOLE
  selection.hidden = whole.hidden = all
  if (!all) Object.assign(selection.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` })
}

function show(message: string, hasPicture: boolean) {
  hint.textContent = message
  stage.hidden = floatBtn.hidden = !hasPicture
  if (!hasPicture) whole.hidden = true
  choose.textContent = video.srcObject ? 'Choose something else' : 'Choose what to pin'
  choose.classList.toggle('primary', !hasPicture)
}
const ready = () => {
  show('Drag over the part you want, or keep the whole picture. Then click Float it.', true)
  select(region)
}

choose.onclick = async () => {
  // Chrome normally jumps to the picked tab or window; stay here so the part can be chosen.
  const Controller = (window as any).CaptureController
  const controller = Controller && new Controller()
  controller?.setFocusBehavior?.('no-focus-change')
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false, controller } as DisplayMediaStreamOptions)
  } catch (e) {
    hint.textContent = (e as Error).message.includes('system')
      ? 'macOS blocked this. Allow Chrome in System Settings → Privacy & Security → Screen & System Audio Recording, then restart Chrome. Pinning a tab works without it.'
      : 'Nothing was picked. Click the button to try again.'
    return
  }
  session?.close()
  stop()
  video.srcObject = stream
  stream.getVideoTracks()[0].addEventListener('ended', () => {
    if (video.srcObject !== stream) return
    session?.close()
    stop()
    show('Sharing stopped. Choose something to pin again.', false)
  })
  await video.play().catch(() => {})
  region = WHOLE
  ready()
}

function stop() {
  for (const t of (video.srcObject as MediaStream | null)?.getTracks() ?? []) t.stop()
  video.srcObject = null
}

whole.onclick = () => select(WHOLE)

stage.onpointerdown = e => {
  e.preventDefault()
  stage.setPointerCapture(e.pointerId)
  const at = (p: PointerEvent) => {
    const r = stage.getBoundingClientRect()
    return [(p.clientX - r.left) / r.width, (p.clientY - r.top) / r.height] as const
  }
  const from = at(e)
  stage.onpointermove = m => select(dragRect(...from, ...at(m)) ?? WHOLE)
  stage.onpointerup = stage.onpointercancel = () => { stage.onpointermove = null }
}

floatBtn.onclick = async () => {
  const size = fitLongSide(region.w * video.videoWidth, region.h * video.videoHeight, prefs.width)
  try {
    session = await openSession(video, { ...size, crop: cropInset(region) })
  } catch {
    hint.textContent = 'Chrome did not open the floating window. Click Float it again.'
    return
  }
  show('Pinned. Keep this tab open while you use other tabs and apps; closing it closes the pin.', false)
  session.window.addEventListener('pagehide', () => {
    session = null
    if (video.srcObject) ready()
  }, { once: true })
}
