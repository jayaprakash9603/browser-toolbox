import type { HostFrameRect } from './protocol'

export function buildHostFrameClipPath(
  width: number,
  height: number,
  cutout: HostFrameRect | null,
): string {
  const outer = `M0 0H${width}V${height}H0Z`
  if (!cutout || cutout.width <= 0 || cutout.height <= 0) return `path('${outer}')`
  const { left, top, width: cutWidth, height: cutHeight } = cutout
  const hole = `M${left} ${top}V${top + cutHeight}H${left + cutWidth}V${top}Z`
  return `path('${outer} ${hole}')`
}
