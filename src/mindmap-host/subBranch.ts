/**
 * Sub-level connector geometry for the engine.
 *
 * The vendored engine ends every sub-level connector at the child's bottom edge, so the child box
 * sits above its line. The host redraws sub-level connectors after each layout:
 *
 * - Most children join the middle of the parent topic's inner side to the middle of the child
 *   topic's inner side, the same way top-level branches join their topics.
 * - The last child of each parent keeps the vendor's joint (the child's bottom edge), so its text
 *   sits under the line, as it did before.
 *
 * Parent and child wrappers have symmetric padding, so their box centres match the topic centres.
 */

const DOWN = 'down'
const LHS = 'lhs'
const FALLBACK_GAP = 30

export type Direction = 'lhs' | 'rhs' | 'down'

export interface SubBranchParams {
  pT: number
  pL: number
  pW: number
  pH: number
  cT: number
  cL: number
  cW: number
  cH: number
  direction: Direction
  isFirst?: boolean
}

/** The parts of the engine the redraw reads. */
export interface SubLineHost {
  container: HTMLElement
  map: HTMLElement
}

function gapOf(container: HTMLElement): number {
  const gap = parseFloat(container.style.getPropertyValue('--node-gap-x'))
  return Number.isFinite(gap) ? gap : FALLBACK_GAP
}

/** Middle-to-middle joint, used for every child except the last. */
export function centredJointPath(gap: number, p: SubBranchParams): string {
  if (p.direction === DOWN) {
    const x1 = p.pL + p.pW / 2
    const y1 = p.pT + p.pH
    const x2 = p.cL + p.cW / 2
    const y2 = p.cT
    const mid = (y1 + y2) / 2
    return `M ${x1} ${y1} C ${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`
  }
  const rightSide = p.direction !== LHS
  // Inner edges of the topic boxes, inside each wrapper's horizontal padding.
  const x1 = rightSide ? p.pL + p.pW - gap : p.pL + gap
  const x2 = rightSide ? p.cL + gap : p.cL + p.cW - gap
  const y1 = p.pT + p.pH / 2
  const y2 = p.cT + p.cH / 2
  const mid = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`
}

/** The vendor's joint (child bottom edge plus a horizontal stub), kept for the last child. */
export function bottomJointPath(gap: number, p: SubBranchParams): string {
  if (p.direction === DOWN) return centredJointPath(gap, p)
  const y1 = p.isFirst ? p.pT + p.pH / 2 : p.pT + p.pH
  const y2 = p.cT + p.cH
  const offset = Math.min((Math.abs(y1 - y2) / 300) * gap, gap)
  if (p.direction === LHS) {
    const xMid = p.pL
    const x1 = xMid + gap
    const x2 = xMid - gap
    const end = p.cL + gap
    return `M ${x1} ${y1} C ${xMid - offset} ${y1} ${xMid + offset} ${y2} ${x2} ${y2} H ${end}`
  }
  const xMid = p.pL + p.pW
  const x1 = xMid - gap
  const x2 = xMid + gap
  const end = p.cL + p.cW - gap
  return `M ${x1} ${y1} C ${xMid + offset} ${y1} ${xMid - offset} ${y2} ${x2} ${y2} H ${end}`
}

type TopicLike = HTMLElement & { nodeObj?: { branchColor?: string } }
type ExpanderLike = HTMLElement & { expanded?: boolean }

function appendPath(svg: SVGSVGElement, d: string, color: string) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  path.setAttribute('stroke', color || '#666')
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke-width', '2')
  svg.appendChild(path)
}

function directionOfMain(main: HTMLElement): Direction {
  const cls = (main.parentElement as HTMLElement).classList
  if (cls.contains(DOWN)) return DOWN
  if (cls.contains(LHS)) return LHS
  return 'rhs'
}

function drawChildren(
  svg: SVGSVGElement,
  gap: number,
  wrapper: HTMLElement,
  branchColor: string,
  direction: Direction,
  isFirst: boolean,
) {
  const parent = wrapper.firstElementChild as HTMLElement | null
  const group = wrapper.children[1] as HTMLElement | undefined
  if (!parent || !group) return
  const children = group.children
  const pT = parent.offsetTop
  const pL = parent.offsetLeft
  const pW = parent.offsetWidth
  const pH = parent.offsetHeight
  for (let i = 0; i < children.length; i++) {
    const child = children[i] as HTMLElement
    const childP = child.firstElementChild as HTMLElement | null
    if (!childP) continue
    const topic = childP.firstElementChild as TopicLike | null
    const color = topic?.nodeObj?.branchColor || branchColor
    const params: SubBranchParams = {
      pT,
      pL,
      pW,
      pH,
      cT: childP.offsetTop,
      cL: childP.offsetLeft,
      cW: childP.offsetWidth,
      cH: childP.offsetHeight,
      direction,
      isFirst,
    }
    const last = i === children.length - 1
    appendPath(svg, last ? bottomJointPath(gap, params) : centredJointPath(gap, params), color)

    const expander = childP.children[1] as ExpanderLike | undefined
    if (!expander || !expander.expanded) continue
    drawChildren(svg, gap, child, color, direction, false)
  }
}

/**
 * Replaces the sub-level connectors the engine just drew. Each sub-level connector takes its
 * child's branch colour, or the top-level branch colour when the child has none.
 */
export function redrawSubLines(host: SubLineHost): void {
  const gap = gapOf(host.container)
  const mains = host.map.querySelectorAll<HTMLElement>('.me-main > .me-wrapper')
  mains.forEach((main) => {
    const svg = main.lastElementChild
    if (!svg || svg.tagName.toLowerCase() !== 'svg') return
    const tpc = main.querySelector<HTMLElement>('.me-tpc')
    const branchColor = tpc?.style.borderColor || '#666'
    const subSvg = svg as unknown as SVGSVGElement
    subSvg.innerHTML = ''
    drawChildren(subSvg, gap, main, branchColor, directionOfMain(main), true)
  })
}
