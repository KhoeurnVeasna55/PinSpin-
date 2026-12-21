export type Angle = 0 | 90 | 180 | 270

export function rotate(angle: Angle, step: 90 | -90): Angle {
  return ((angle + step + 360) % 360) as Angle
}

// Box the video needs so that, once turned by `angle`, it fills a w×h window.
export function rotatedBox(angle: Angle, w: number, h: number) {
  return angle % 180 === 0 ? { width: w, height: h } : { width: h, height: w }
}
