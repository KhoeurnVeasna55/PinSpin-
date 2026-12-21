export type Angle = 0 | 90 | 180 | 270

export function rotate(angle: Angle, step: 90 | -90): Angle {
  return ((angle + step + 360) % 360) as Angle
}

// Box the video needs so that, once turned by `angle`, it fills a w×h window.
export function rotatedBox(angle: Angle, w: number, h: number) {
  return angle % 180 === 0 ? { width: w, height: h } : { width: h, height: w }
}

export type Corner = 'tl' | 'tr' | 'bl' | 'br'

export function nearestCorner(x: number, y: number, w: number, h: number): Corner {
  return `${y < h / 2 ? 't' : 'b'}${x < w / 2 ? 'l' : 'r'}` as Corner
}

// New playback time after skipping `delta` seconds, kept inside the video.
// Live streams (Infinity) and not-yet-loaded videos (NaN) only stop at 0.
export function skipTo(current: number, delta: number, duration: number): number {
  const t = Math.max(0, current + delta)
  return Number.isFinite(duration) ? Math.min(duration, t) : t
}
