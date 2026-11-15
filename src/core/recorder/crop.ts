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
    viewportWidth: crop.viewportWidth,
    viewportHeight: crop.viewportHeight,
    devicePixelRatio: crop.devicePixelRatio,
    exact: crop.exact,
  }
}

/** Build a crop from a CSS-pixel box in the current tab viewport. */
export function cropFromViewportRect(
  rect: { x: number; y: number; width: number; height: number },
  viewportWidth: number,
  viewportHeight: number,
  extra: Pick<CropRect, 'devicePixelRatio' | 'exact'> = {},
): CropRect {
  const vw = Math.max(1, viewportWidth)
  const vh = Math.max(1, viewportHeight)
  return normalizeCrop({
    x: rect.x / vw,
    y: rect.y / vh,
    width: rect.width / vw,
    height: rect.height / vh,
    viewportWidth: vw,
    viewportHeight: vh,
    ...extra,
  })
}

/**
 * Keep recorded pixels inside the dashed guide. Overlay chrome (outline, handles,
 * label) sits on the tab and would otherwise be baked into the file.
 */
export const REGION_GUIDE_INSET_PX = 28

export function insetCrop(
  crop: CropRect,
  viewportWidth: number,
  viewportHeight: number,
  insetPx = REGION_GUIDE_INSET_PX,
): CropRect {
  const next = normalizeCrop(crop)
  const ix = Math.min(next.width / 3, insetPx / Math.max(1, viewportWidth))
  const iy = Math.min(next.height / 3, insetPx / Math.max(1, viewportHeight))
  return normalizeCrop({
    x: next.x + ix,
    y: next.y + iy,
    width: next.width - 2 * ix,
    height: next.height - 2 * iy,
  })
}

/** Place the CSS viewport inside the captured frame (tab capture often letterboxes). */
export function cropVideoPlacement(
  crop: CropRect,
  videoWidth: number,
  videoHeight: number,
): { scale: number; offsetX: number; offsetY: number; cssW: number; cssH: number; dpr: number } {
  const vw = Math.max(1, Math.round(videoWidth))
  const vh = Math.max(1, Math.round(videoHeight))
  const cssW = Math.max(1, crop.viewportWidth ?? vw)
  const cssH = Math.max(1, crop.viewportHeight ?? vh)
  const dpr =
    crop.devicePixelRatio && crop.devicePixelRatio > 0 ? crop.devicePixelRatio : vw / cssW
  const contentW = cssW * dpr
  const contentH = cssH * dpr
  const scale = Math.min(vw / contentW, vh / contentH)
  return {
    scale,
    offsetX: (vw - contentW * scale) / 2,
    offsetY: (vh - contentH * scale) / 2,
    cssW,
    cssH,
    dpr,
  }
}

export function cropSourceRect(
  crop: CropRect,
  videoWidth: number,
  videoHeight: number,
  inset = false,
): { sx: number; sy: number; sw: number; sh: number } {
  const vw = Math.max(1, Math.round(videoWidth))
  const vh = Math.max(1, Math.round(videoHeight))
  const place = cropVideoPlacement(crop, vw, vh)
  const next = inset && !crop.exact ? insetCrop(crop, place.cssW, place.cssH) : normalizeCrop(crop)
  const unitX = place.cssW * place.dpr * place.scale
  const unitY = place.cssH * place.dpr * place.scale
  const sx = Math.min(vw - 1, Math.max(0, Math.round(place.offsetX + next.x * unitX)))
  const sy = Math.min(vh - 1, Math.max(0, Math.round(place.offsetY + next.y * unitY)))
  return {
    sx,
    sy,
    sw: Math.min(vw - sx, Math.max(1, Math.round(next.width * unitX))),
    sh: Math.min(vh - sy, Math.max(1, Math.round(next.height * unitY))),
  }
}
