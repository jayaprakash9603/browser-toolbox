/**
 * Sub-level connector geometry for the engine's `generateSubBranch` option.
 *
 * The vendored default ends every child connector at the child's bottom edge and then runs a
 * horizontal stub, so each child box sits above its line. This version joins the middle of the
 * parent topic's inner side to the middle of the child topic's inner side, the same way the
 * top-level branches join their topics. Parent and child wrappers have symmetric padding, so their
 * box centres match the topic centres.
 */

const DOWN = 'down'
const LHS = 'lhs'
const FALLBACK_GAP = 30

export interface SubBranchParams {
  pT: number
  pL: number
  pW: number
  pH: number
  cT: number
  cL: number
  cW: number
  cH: number
  direction: unknown
}

function gapOf(context: unknown): number {
  const container = (context as { container?: HTMLElement } | undefined)?.container
  const gap = parseFloat(container?.style.getPropertyValue('--node-gap-x') ?? '')
  return Number.isFinite(gap) ? gap : FALLBACK_GAP
}

export function subBranchPath(this: unknown, p: SubBranchParams): string {
  if (p.direction === DOWN) {
    // Top-down layout: parent bottom centre to child top centre.
    const x1 = p.pL + p.pW / 2
    const y1 = p.pT + p.pH
    const x2 = p.cL + p.cW / 2
    const y2 = p.cT
    const mid = (y1 + y2) / 2
    return `M ${x1} ${y1} C ${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`
  }

  const gap = gapOf(this)
  const rightSide = p.direction !== LHS
  // Inner edges of the topic boxes, inside each wrapper's horizontal padding.
  const x1 = rightSide ? p.pL + p.pW - gap : p.pL + gap
  const x2 = rightSide ? p.cL + gap : p.cL + p.cW - gap
  const y1 = p.pT + p.pH / 2
  const y2 = p.cT + p.cH / 2
  const mid = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`
}
