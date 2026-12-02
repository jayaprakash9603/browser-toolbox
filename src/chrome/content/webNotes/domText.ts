import { WEB_NOTES_HOST_ID } from '@/core/webNotes/constants'

export const WEB_NOTES_LAYER_ID = 'tbx-web-notes-layer'

export interface TextSlice {
  node: Text
  start: number
  end: number
}

export interface DocumentTextMap {
  text: string
  slices: TextSlice[]
}

function skipElement(element: Element): boolean {
  if (element.id === WEB_NOTES_HOST_ID || element.id === WEB_NOTES_LAYER_ID) return true
  const tag = element.tagName
  return tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA' || tag === 'INPUT'
}

export function mapDocumentText(root: Node = document.body): DocumentTextMap {
  const slices: TextSlice[] = []
  let text = ''
  const walk = (node: Node) => {
    if (node instanceof Element) {
      if (skipElement(node)) return
      node.childNodes.forEach(walk)
      return
    }
    if (!(node instanceof Text)) return
    const value = node.nodeValue ?? ''
    if (!value) return
    slices.push({ node, start: text.length, end: text.length + value.length })
    text += value
  }
  walk(root)
  return { text, slices }
}

export function rangeFromOffsets(map: DocumentTextMap, start: number, end: number): Range | null {
  const from = map.slices.find((slice) => start >= slice.start && start < slice.end)
  const to = map.slices.find((slice) => end > slice.start && end <= slice.end) ?? map.slices.find((slice) => end >= slice.start && end <= slice.end)
  if (!from || !to) return null
  const range = document.createRange()
  const startOffset = Math.max(0, Math.min(from.node.length, start - from.start))
  const endOffset = Math.max(0, Math.min(to.node.length, end - to.start))
  range.setStart(from.node, startOffset)
  range.setEnd(to.node, endOffset)
  return range
}

export function offsetsFromRange(map: DocumentTextMap, range: Range): { start: number; end: number } | null {
  const startSlice = map.slices.find((slice) => slice.node === range.startContainer)
  const endSlice = map.slices.find((slice) => slice.node === range.endContainer)
  if (!startSlice || !endSlice) return null
  return {
    start: startSlice.start + range.startOffset,
    end: endSlice.start + range.endOffset,
  }
}

export function xpathFor(node: Node): string {
  const element = node instanceof Element ? node : node.parentElement
  if (!element) return ''
  const parts: string[] = []
  for (let current: Element | null = element; current && current !== document.documentElement; current = current.parentElement) {
    const tag = current.tagName.toLowerCase()
    const siblings = current.parentElement ? [...current.parentElement.children].filter((item) => item.tagName === current!.tagName) : []
    const index = siblings.indexOf(current) + 1
    parts.unshift(`${tag}[${index}]`)
  }
  return `/${parts.join('/')}`
}

export function elementFromXpath(path: string): Element | null {
  try {
    const result = document.evaluate(path, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null)
    return result.singleNodeValue instanceof Element ? result.singleNodeValue : null
  } catch {
    return null
  }
}
