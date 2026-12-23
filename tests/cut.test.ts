// @vitest-environment node
import { expect, test } from 'vitest'
import { BufferSource, BufferTarget, EncodedPacket, EncodedPacketSink, EncodedVideoPacketSource, Input, Output, WEBM, WebMOutputFormat } from 'mediabunny'
import { cut } from '../src/offscreen/cut'

// 10 seconds, 10 pictures a second, a key picture every 2 seconds.
async function clip() {
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() })
  const track = new EncodedVideoPacketSource('vp8')
  output.addVideoTrack(track)
  await output.start()
  for (let i = 0; i < 100; i++) {
    const packet = new EncodedPacket(new Uint8Array([i, 1, 2, 3]), i % 20 ? 'delta' : 'key', i / 10, 0.1)
    await track.add(packet, { decoderConfig: { codec: 'vp8', codedWidth: 64, codedHeight: 36 } })
  }
  await output.finalize()
  return output.target.buffer!
}

test('cut keeps only the asked part, starting at the key picture before it', async () => {
  const progress: number[] = []
  const result = await cut(new BufferSource(await clip()), 5, 7, p => progress.push(p))
  expect(result.type).toBe('webm')
  const input = new Input({ source: new BufferSource(result.buffer), formats: [WEBM] })
  const ids: number[] = []
  for await (const p of new EncodedPacketSink((await input.getPrimaryVideoTrack())!).packets()) ids.push(p.data[0])
  expect(ids[0]).toBe(40) // 4.0s: the last key picture before 5s
  expect(ids.at(-1)).toBeGreaterThanOrEqual(69)
  expect(ids.at(-1)).toBeLessThanOrEqual(71)
  expect(progress.at(-1)).toBeGreaterThan(0)
})

test('cut refuses something that is not a video, and stops when cancelled', async () => {
  await expect(cut(new BufferSource(new TextEncoder().encode('<h1>log in</h1>').buffer), 0, 1, () => {})).rejects.toThrow()
  await expect(cut(new BufferSource(await clip()), 5, 7, () => {}, AbortSignal.abort())).rejects.toThrow()
})
