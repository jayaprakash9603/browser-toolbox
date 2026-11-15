import type { CropRect } from './types'

const MIN_FRACTION = 0.04

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

/** Keep a viewport-normalized crop on screen with a usable minimum size. */
export function normalizeCrop(crop: CropRect): CropRect {
  const width = Math.max(MIN_FRACTION, clamp01(crop.width))
  const height = Math.max(MIN_FRACTION, clamp01(crop.height))
  return {
    x: clamp01(Math.min(crop.x, 1 - width)),
    y: clamp01(Math.min(crop.y, 1 - height)),
    width: Math.min(width, 1),
    height: Math.min(height, 1),
  }
}

export function cropSourceRect(
  crop: CropRect,
  videoWidth: number,
  videoHeight: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const vw = Math.max(1, Math.round(videoWidth))
  const vh = Math.max(1, Math.round(videoHeight))
  const next = normalizeCrop(crop)
  const sx = Math.min(vw - 1, Math.max(0, Math.round(next.x * vw)))
  const sy = Math.min(vh - 1, Math.max(0, Math.round(next.y * vh)))
  return {
    sx,
    sy,
    sw: Math.min(vw - sx, Math.max(1, Math.round(next.width * vw))),
    sh: Math.min(vh - sy, Math.max(1, Math.round(next.height * vh))),
  }
}
