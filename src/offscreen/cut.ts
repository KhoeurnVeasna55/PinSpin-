import {
  BufferTarget, Conversion, Input, MATROSKA, MkvOutputFormat, MovOutputFormat, MP4, Mp4OutputFormat, Output, QTFF, type Source, WEBM, WebMOutputFormat,
} from 'mediabunny'

// Copies seconds a–b out of a video file without re-encoding, so nothing is lost in quality.
// A copy must begin at a key picture, so it may start a little before `a`.
// shortcut: the cut part is held in memory, so it fails above about 2 GB; stream it to disk if people need that.
export async function cut(source: Source, a: number, b: number, onProgress: (p: number) => void, signal?: AbortSignal) {
  const input = new Input({ source, formats: [MP4, QTFF, WEBM, MATROSKA] })
  try {
    const from = await input.getFormat()
    const [type, format] = from === WEBM ? ['webm', new WebMOutputFormat()] as const
      : from === MATROSKA ? ['mkv', new MkvOutputFormat()] as const
      : from === QTFF ? ['mov', new MovOutputFormat()] as const
      : ['mp4', new Mp4OutputFormat()] as const
    const output = new Output({ format, target: new BufferTarget() })
    const job = await Conversion.init({
      input, output, trim: { start: a, end: b }, copy: { mode: 'forced', shiftTolerance: Infinity }, showWarnings: false,
    })
    // Better no file than one that silently lost its picture or sound.
    const lost = job.discardedTracks.some(d => d.track.type === 'video' || d.track.type === 'audio')
    if (!job.isValid || lost) throw new Error('This file cannot be cut')
    signal?.throwIfAborted()
    signal?.addEventListener('abort', () => { void job.cancel() }, { once: true })
    job.onProgress = onProgress
    await job.execute()
    return { buffer: output.target.buffer!, type }
  } finally {
    input.dispose()
  }
}
