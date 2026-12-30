/**
 * Keeps relation arrows clear of topic boxes. The engine draws each arrow as a cubic curve whose
 * control points sit at `delta1` and `delta2` from the centres of its two topics. When that curve
 * crosses a topic it does not connect, this module moves both control points sideways, in steps,
 * until the curve is clear or the least-blocked option is found. It only edits the arrow's delta
 * values and asks the engine to redraw arrows, so the engine's own layout code stays untouched.
 */

export interface Point {
  x: number
  y: number
}

export interface RoutableArrow {
  id: string
  from: string
  to: string
  delta1?: Point
  delta2?: Point
}

interface Box {
  cx: number
  cy: number
  halfW: number
  halfH: number
}

/** Steps tried, in layout pixels, perpendicular to the line between the two topics. */
const SHIFTS = [60, 120, 180, 240, 320, 400, 500, 600]
/** Samples taken along each curve when testing for crossings. */
const SAMPLES = 48
/** Clearance around a box, so a curve grazing its border counts as a crossing. */
const MARGIN = 3

/** Same accumulation the engine uses to place a topic inside the node container. */
export function offsetWithin(
  container: HTMLElement,
  el: HTMLElement,
): { left: number; top: number } {
  let left = 0
  let top = 0
  let node: HTMLElement | null = el
  while (node && node !== container) {
    left += node.offsetLeft
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { left, top }
}

export function boxOf(container: HTMLElement, el: HTMLElement): Box {
  const { left, top } = offsetWithin(container, el)
  const halfW = el.offsetWidth / 2
  const halfH = el.offsetHeight / 2
  return { cx: left + halfW, cy: top + halfH, halfW, halfH }
}

/** Point where the ray from the box centre toward the control point leaves the box. */
export function borderPoint(box: Box, ctrl: Point): Point {
  const dx = ctrl.x - box.cx
  const dy = ctrl.y - box.cy
  const len = Math.hypot(dx, dy)
  if (len === 0 || (box.halfW === 0 && box.halfH === 0)) return { x: box.cx, y: box.cy }
  const ux = dx / len
  const uy = dy / len
  const t = Math.min(
    box.halfW / Math.max(Math.abs(ux), 1e-9),
    box.halfH / Math.max(Math.abs(uy), 1e-9),
  )
  return { x: box.cx + ux * t, y: box.cy + uy * t }
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

/** Number of obstacle boxes the curve passes through. */
function crossings(curve: [Point, Point, Point, Point], obstacles: Box[]): number {
  let hits = 0
  for (const obstacle of obstacles) {
    const hw = obstacle.halfW + MARGIN
    const hh = obstacle.halfH + MARGIN
    for (let i = 1; i < SAMPLES; i++) {
      const p = cubicAt(curve[0], curve[1], curve[2], curve[3], i / SAMPLES)
      if (Math.abs(p.x - obstacle.cx) < hw && Math.abs(p.y - obstacle.cy) < hh) {
        hits += 1
        break
      }
    }
  }
  return hits
}

interface Geometry {
  curve: [Point, Point, Point, Point]
  fromBox: Box
  toBox: Box
}

function geometry(fromBox: Box, toBox: Box, d1: Point, d2: Point): Geometry {
  const c1 = { x: fromBox.cx + d1.x, y: fromBox.cy + d1.y }
  const c2 = { x: toBox.cx + d2.x, y: toBox.cy + d2.y }
  return {
    curve: [borderPoint(fromBox, c1), c1, c2, borderPoint(toBox, c2)],
    fromBox,
    toBox,
  }
}

export interface RouteHost {
  nodes: HTMLElement
  arrows: RoutableArrow[]
  findTopic(id: string): HTMLElement | null
  topics(): HTMLElement[]
}

/**
 * Moves blocked arrows to the clearest nearby route. Returns true when any arrow changed, so the
 * caller knows to redraw.
 */
export function routeBlockedArrows(host: RouteHost): boolean {
  const topics = host.topics()
  let changed = false

  for (const arrow of host.arrows) {
    if (!arrow.delta1 || !arrow.delta2) continue
    const fromEl = host.findTopic(arrow.from)
    const toEl = host.findTopic(arrow.to)
    if (!fromEl || !toEl) continue

    const fromBox = boxOf(host.nodes, fromEl)
    const toBox = boxOf(host.nodes, toEl)
    const obstacles = topics
      .filter((el) => el !== fromEl && el !== toEl)
      .map((el) => boxOf(host.nodes, el))

    const current = crossings(geometry(fromBox, toBox, arrow.delta1, arrow.delta2).curve, obstacles)
    if (current === 0) continue

    const dx = toBox.cx - fromBox.cx
    const dy = toBox.cy - fromBox.cy
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len

    let best = { hits: current, d1: arrow.delta1, d2: arrow.delta2 }
    // Each step moves both control points, or only one of them, to either side.
    const trials: Array<[number, number]> = [
      [1, 1],
      [1, 0],
      [0, 1],
    ]
    search: for (const shift of SHIFTS) {
      for (const [w1, w2] of trials) {
        for (const sign of [1, -1]) {
          const d1 = {
            x: arrow.delta1.x + nx * shift * sign * w1,
            y: arrow.delta1.y + ny * shift * sign * w1,
          }
          const d2 = {
            x: arrow.delta2.x + nx * shift * sign * w2,
            y: arrow.delta2.y + ny * shift * sign * w2,
          }
          const hits = crossings(geometry(fromBox, toBox, d1, d2).curve, obstacles)
          if (hits < best.hits) best = { hits, d1, d2 }
          if (hits === 0) break search
        }
      }
    }

    if (best.d1 !== arrow.delta1) {
      arrow.delta1 = { x: Math.round(best.d1.x), y: Math.round(best.d1.y) }
      arrow.delta2 = { x: Math.round(best.d2.x), y: Math.round(best.d2.y) }
      changed = true
    }
  }

  return changed
}
