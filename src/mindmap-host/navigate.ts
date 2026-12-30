/**
 * Locates, focuses, and presents topics. Uses only engine members the editor declares
 * (`map`, `selectNode`, `scrollIntoView`, `focusNode`, `editable`), so no engine internals are read.
 */
import type { TopicElement } from './topicPatch'

export interface TopicNavigationHost {
  map: HTMLElement
  selectNode(tpc: TopicElement): void
  scrollIntoView(el: HTMLElement, forceCenter?: boolean): void
}

export interface PresentationHost {
  editable: boolean
  focusNode(tpc: TopicElement): void
}

export function findTopicElement(host: { map: HTMLElement }, id: string): TopicElement | undefined {
  // The engine renders each topic as a div with the `me-tpc` class, not as a custom element.
  const candidates = host.map.querySelectorAll<TopicElement>('.me-tpc')
  for (const el of Array.from(candidates)) {
    if (el.nodeObj?.id === id) return el
  }
  return undefined
}

/** Selects the topic and scrolls it into view. Returns false when the id is not on the canvas. */
export function focusTopic(host: TopicNavigationHost, id: string): boolean {
  const el = findTopicElement(host, id)
  if (!el) return false
  host.selectNode(el)
  host.scrollIntoView(el, true)
  return true
}

/**
 * Enters focus (presentation) mode on one topic. The engine then renders only that subtree, so the
 * map is read-only for the duration: `editable` is turned off as well. Leaving the mode reloads the
 * map from storage, which discards anything typed during the presentation and resets undo history.
 */
export function startPresentation(host: PresentationHost, el: TopicElement): void {
  host.editable = false
  host.focusNode(el)
}
