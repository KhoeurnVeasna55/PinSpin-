export type Angle = 0 | 90 | 180 | 270

export function rotate(angle: Angle, step: 90 | -90): Angle {
  return ((angle + step + 360) % 360) as Angle
}

// Box the video needs so that, once turned by `angle`, it fills a w×h window.
export function rotatedBox(angle: Angle, w: number, h: number) {
  return angle % 180 === 0 ? { width: w, height: h } : { width: h, height: w }
}

// New playback time after skipping `delta` seconds, kept inside the video.
// Live streams (Infinity) and not-yet-loaded videos (NaN) only stop at 0.
export function skipTo(current: number, delta: number, duration: number): number {
  const t = Math.max(0, current + delta)
  return Number.isFinite(duration) ? Math.min(duration, t) : t
}

// 65 → "1:05", 3725 → "1:02:05", like YouTube's player.
export function formatTime(sec: number): string {
  const t = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]

// Next preset above or below `rate` (which may be a speed the site picked), wrapping at the ends.
export function nextSpeed(rate: number, dir: 1 | -1): number {
  return dir > 0 ? SPEEDS.find(s => s > rate) ?? SPEEDS[0] : SPEEDS.findLast(s => s < rate) ?? SPEEDS[SPEEDS.length - 1]
}

// A picked region, as fractions (0–1) of the whole picture.
export interface Region { x: number; y: number; w: number; h: number }

// Region between two drag points in any direction; null when too small to be meant (a click).
export function dragRect(ax: number, ay: number, bx: number, by: number): Region | null {
  const [x1, y1, x2, y2] = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
    .map(n => Math.min(1, Math.max(0, n)))
  const w = x2 - x1, h = y2 - y1
  return w < 0.02 || h < 0.02 ? null : { x: x1, y: y1, w, h }
}

// CSS object-view-box value that shows only this region.
export function cropInset({ x, y, w, h }: Region): string {
  return `inset(${y * 100}% ${(1 - x - w) * 100}% ${(1 - y - h) * 100}% ${x * 100}%)`
}

// Same shape as w×h, with its longer side set to `long`.
export function fitLongSide(w: number, h: number, long: number) {
  const k = long / Math.max(w, h)
  return { width: Math.round(w * k), height: Math.round(h * k) }
}
