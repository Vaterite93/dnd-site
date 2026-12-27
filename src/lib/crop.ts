import type { Crop } from './types'

export const CENTERED: Crop = { x: 0.5, y: 0.5, zoom: 1 }
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

/** Size 1 just fills the frame, so there are never empty edges. */
export const zoomCrop = (c: Crop, zoom: number): Crop => ({ ...c, zoom: clamp(zoom, 1, 5) })

/** Moves the picture by a number of pixels, in a square frame. `ratio` is the picture's width / height. */
export function panCrop(c: Crop, dx: number, dy: number, frame: number, ratio: number): Crop {
  const move = (at: number, d: number, length: number) => {
    const spare = length * c.zoom - frame
    return spare < 0.5 ? at : clamp(at - d / spare, 0, 1)
  }
  return { ...c, x: move(c.x, dx, frame * Math.max(1, ratio)), y: move(c.y, dy, frame * Math.max(1, 1 / ratio)) }
}
