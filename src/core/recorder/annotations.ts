import type { RecorderBrushSize } from './types'

export const ANNOTATION_COLORS = ['#ef4444', '#fbbf24', '#10b981', '#3b82f6', '#a855f7'] as const

export const BRUSH_WIDTH: Record<RecorderBrushSize, number> = {
  thin: 2,
  medium: 3.5,
  thick: 6,
}

export type AnnotationTool =
  | 'pointer'
  | 'pen'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'line'
  | 'text'
  | 'number'
  | 'blur'
  | 'eraser'
  | 'stamp'
  | 'region'

export interface Point {
  x: number
  y: number
}

export interface AnnotationShape {
  id: string
  tool: Exclude<AnnotationTool, 'pointer' | 'eraser'>
  color: string
  width: number
  points: Point[]
  text?: string
  number?: number
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function shapeHits(shape: AnnotationShape, point: Point, extra = 10): boolean {
  if (shape.tool === 'pen') {
    return shape.points.some((p) => distance(p, point) <= shape.width + extra)
  }
  const xs = shape.points.map((p) => p.x)
  const ys = shape.points.map((p) => p.y)
  if (!xs.length || !ys.length) return false
  const minX = Math.min(...xs) - extra
  const maxX = Math.max(...xs) + extra
  const minY = Math.min(...ys) - extra
  const maxY = Math.max(...ys) + extra
  return point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY
}

export function eraseAt(shapes: AnnotationShape[], point: Point): AnnotationShape[] {
  return shapes.filter((shape) => !shapeHits(shape, point))
}

export function pushHistory<T>(past: T[], present: T, max = 40): T[] {
  const next = [...past, present]
  return next.length > max ? next.slice(next.length - max) : next
}
