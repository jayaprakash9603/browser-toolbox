/**
 * LetXPath locator glue. Copyright (c) 2020 Koushik Chatterjee, BSD-3-Clause (see vendor/letxpath/LICENSE).
 *
 * Adapted from vendor/letxpath/app/src/content.ts: buildXpath, addAllXpathAttributesBased, getIDXPath,
 * getClassXPath, getNameXPath, xpathText and xpathFollowingSibling. Differences from upstream:
 * - No chrome listeners, window globals, messaging, or recorder hooks. content.ts runs those at import time.
 * - Anchor mode (boolAnchor 1) is not ported. It needs two picks and imports sendMessage from content.ts.
 * - Entries carry a family and an attribute instead of upstream priority numbers. The merge ranks by attributePriority.
 * - The letxxpath marker is removed in `finally`, so the page is never left modified.
 * - Upstream stores some "Unique" entries as raw values (id, name, class). Here they are real XPath expressions.
 * - Upstream pushes the bare tag name ("input") into the XPath list. Here it is a CSS entry.
 * - Upstream sets state.tag to "select" for table cells. Here the real tag is kept, and `table` marks table mode.
 * - Upstream rejects shadow hosts and shadow-tree elements. The engine does the same (see engine.ts).
 *
 * Upstream helper modules run unchanged against the shared `state` singleton, which is reset per call.
 * Calls are synchronous, so the singleton is never shared between two in-flight calls.
 */
import { getClassCSS, getLongCssPath, getXPathWithPosition } from '@letxpath-upstream/app/src/getCSS'
import { findLabel } from '@letxpath-upstream/app/src/getLabel'
import { getMethodOrVarText, getVariableAndMethodName } from '@letxpath-upstream/app/src/methodName'
import { addPreviousSibling, getParent } from '@letxpath-upstream/app/src/parentElements'
import { handleTable } from '@letxpath-upstream/app/src/handleTable'
import { state, type WebTableDetails } from '@letxpath-upstream/app/src/state'
import { getTextBasedXPath } from '@letxpath-upstream/app/src/textXPath'
import {
  addIndexToXpath,
  filterAttributesFromElement,
  frameXPath,
  getNumberOfXPath,
} from '@letxpath-upstream/app/src/utils'
import { escapeXpathString } from '@letxpath-upstream/app/src/xpathUtils'
import { escapeCssAttr, escapeCssIdent } from '@/core/engines/selector-studio/escape'
import type { LetXPathFamily } from '@/core/engines/selector-studio/letxpathTypes'

export interface GlueEntry {
  kind: 'xpath' | 'css'
  family: LetXPathFamily
  label: string
  attribute: string | null
  expression: string
}

export interface GlueOutput {
  entries: GlueEntry[]
  tag: string
  type: string | null
  variableName: string | null
  methodName: string | null
  frameXPath: string | null
  table: WebTableDetails | null
}

const MARKER = 'letX'
const TABLE_MARKER = 'letxpathtable'

function resetState(doc: Document): void {
  state.elementOwnerDocument = doc
  state.maxIndex = 20
  state.maxId = 3
  state.XPATHDATA = []
  state.CSSPATHDATA = []
  state.atrributesArray = []
  state.webTableDetails = null
  state.frameXPATH = null
  state.type = null
  state.tag = null
  state.variablename = null
  state.variableName = null
  state.methodName = null
  state.tagArrHolder = []
  state.dupArray = []
  state.setPreOrFol = null
}

/** Removes every marker this module can leave behind, including ones from an earlier aborted call. */
function clearMarkers(doc: Document): void {
  for (const el of Array.from(doc.querySelectorAll('[letxxpath]'))) el.removeAttribute('letxxpath')
  for (const el of Array.from(doc.querySelectorAll(`[letxpath="${TABLE_MARKER}"]`))) {
    el.removeAttribute('letxpath')
  }
}

function normalizeName(value: string | null): string {
  if (value && value.length >= 2 && value.length < 25) return value
  return value ? value.slice(0, 12) : 'ele'
}

/** Upstream derives variable and method names from the element's visible text (methodName.ts). */
function resolveNames(element: HTMLElement): { variableName: string | null; methodName: string | null } {
  try {
    getVariableAndMethodName(getMethodOrVarText(element))
    const variableName = normalizeName(state.variableName)
    const methodName = normalizeName(state.methodName)
    return {
      variableName: variableName.length > 1 ? variableName : 'ele',
      methodName: methodName.length > 1 ? methodName : 'ele',
    }
  } catch {
    return { variableName: null, methodName: state.methodName }
  }
}

/** SVG picks are resolved to their owning viewport element, as upstream does. */
function locatorTarget(element: HTMLElement): HTMLElement {
  const svgLike =
    (element as unknown as { farthestViewportElement?: unknown }).farthestViewportElement !== undefined ||
    element.tagName === 'SVG' ||
    element.tagName === 'svg'
  if (!svgLike) return element
  try {
    return (element as unknown as { farthestViewportElement: { parentNode: HTMLElement } })
      .farthestViewportElement.parentNode
  } catch {
    return element.parentNode as HTMLElement
  }
}

function emitIdLocators(element: HTMLElement, tagName: string, emit: (entry: GlueEntry) => void): void {
  const id = element.id
  if (!id || new RegExp(`\\d{${state.maxId},}`, 'g').test(id)) return
  const tempId = `[@id=${escapeXpathString(id)}]`
  const count = getNumberOfXPath(`//*${tempId}`)
  if (count === 1) {
    emit({ kind: 'xpath', family: 'attribute', label: 'Unique ID', attribute: 'id', expression: `//*${tempId}` })
    emit({
      kind: 'css',
      family: 'attribute',
      label: 'Unique ID',
      attribute: 'id',
      expression: `#${escapeCssIdent(id)}`,
    })
  } else if (count !== undefined && count > 1) {
    const base = `//${tagName}${tempId}`
    emit({
      kind: 'xpath',
      family: 'attribute',
      label: 'XPath using Id',
      attribute: 'id',
      expression: addIndexToXpath(base) || base,
    })
  }
}

function emitNameLocators(element: HTMLElement, tagName: string, emit: (entry: GlueEntry) => void): void {
  const nameAttr = element.getAttribute('name')
  if (!nameAttr || /\d{3,}/.test(nameAttr)) return
  const tempName = `[@name=${escapeXpathString(nameAttr)}]`
  const count = getNumberOfXPath(`//*${tempName}`)
  if (count === 1) {
    emit({
      kind: 'xpath',
      family: 'attribute',
      label: 'Unique Name',
      attribute: 'name',
      expression: `//*${tempName}`,
    })
    emit({
      kind: 'css',
      family: 'attribute',
      label: 'Unique Name',
      attribute: 'name',
      expression: `${tagName}[name="${escapeCssAttr(nameAttr)}"]`,
    })
  } else if (count !== undefined && count > 1) {
    const indexed = addIndexToXpath(`//${tagName}${tempName}`)
    if (indexed != null) {
      emit({
        kind: 'xpath',
        family: 'attribute',
        label: 'Name based XPath',
        attribute: 'name',
        expression: indexed,
      })
    }
  }
}

function emitClassLocators(
  element: HTMLElement,
  tagName: string,
  emit: (entry: GlueEntry) => void,
  collect: (run: () => void, family: LetXPathFamily, attribute: string | null) => void,
): void {
  collect(() => getClassCSS(element), 'attribute', 'class')
  const className = element.className
  if (typeof className !== 'string' || className === '') return
  const classes = className.trim().split(/\s+/).filter(Boolean)

  if (classes.length > 2) {
    const cl = `${classes[0]} ${classes[1]}`
    const temp = `//${tagName}[contains(@class,${escapeXpathString(cl)})]`
    const count = getNumberOfXPath(temp)
    if (count === 0) return
    if (count === 1) {
      emit({
        kind: 'css',
        family: 'attribute',
        label: 'Unique class css',
        attribute: 'class',
        expression: `${tagName}.${escapeCssIdent(classes[0])}.${escapeCssIdent(classes[1])}`,
      })
    }
    const expression = count !== undefined && count > 1 ? addIndexToXpath(temp) || temp : temp
    emit({ kind: 'xpath', family: 'attribute', label: 'Class based XPath', attribute: 'class', expression })
    return
  }

  const tempClass = `//*[@class=${escapeXpathString(className)}]`
  if (getNumberOfXPath(tempClass) === 1 && classes.length === 1) {
    emit({
      kind: 'xpath',
      family: 'attribute',
      label: 'Unique Class Atrribute',
      attribute: 'class',
      expression: tempClass,
    })
    emit({
      kind: 'css',
      family: 'attribute',
      label: 'Unique Class Atrribute',
      attribute: 'class',
      expression: `.${escapeCssIdent(classes[0])}`,
    })
    return
  }

  const classBased = `//${tagName}[@class=${escapeXpathString(className)}]`
  const count = getNumberOfXPath(classBased)
  if (count === 0) return
  const expression = count !== undefined && count > 1 ? addIndexToXpath(classBased) || classBased : classBased
  emit({ kind: 'xpath', family: 'attribute', label: 'Class based XPath', attribute: 'class', expression })
}

function emitGenericAttribute(item: Attr, tagName: string, emit: (entry: GlueEntry) => void): void {
  const value = item.value
  if (value === '') return
  const attributeXPath = `//${tagName}[@${item.name}=${escapeXpathString(value)}]`
  if (getNumberOfXPath(attributeXPath) === 1) {
    emit({
      kind: 'xpath',
      family: 'attribute',
      label: item.name,
      attribute: item.name,
      expression: attributeXPath,
    })
    emit({
      kind: 'css',
      family: 'attribute',
      label: item.name,
      attribute: item.name,
      expression: `${tagName}[${escapeCssIdent(item.name)}="${escapeCssAttr(value)}"]`,
    })
    return
  }
  const indexed = addIndexToXpath(attributeXPath)
  if (indexed !== undefined && indexed !== null) {
    emit({ kind: 'xpath', family: 'attribute', label: item.name, attribute: item.name, expression: indexed })
  }
}

/**
 * Collects XPath and CSS locators for one picked element.
 * Never throws for ordinary DOM input; the caller still guards against unexpected failures.
 */
export function collectLocators(element: HTMLElement): GlueOutput {
  const doc = element.ownerDocument
  const entries: GlueEntry[] = []
  const emit = (entry: GlueEntry): void => {
    entries.push(entry)
    const row: [number, string, string] = [0, entry.label, entry.expression]
    if (entry.kind === 'xpath') state.XPATHDATA.push(row)
    else state.CSSPATHDATA.push(row)
  }
  // Helper modules push straight into state. Copy the tuples they added, tagged with the call-site family.
  const collect = (run: () => void, family: LetXPathFamily, attribute: string | null): void => {
    const xStart = state.XPATHDATA.length
    const cStart = state.CSSPATHDATA.length
    try {
      run()
    } catch {
      // Upstream helpers guard their own DOM access. Keep whatever they produced before a throw.
    }
    for (const [, label, expression] of state.XPATHDATA.slice(xStart)) {
      entries.push({ kind: 'xpath', family, label, attribute, expression })
    }
    for (const [, label, expression] of state.CSSPATHDATA.slice(cStart)) {
      entries.push({ kind: 'css', family, label, attribute, expression })
    }
  }

  resetState(doc)
  try {
    clearMarkers(doc)
    element.setAttribute('letxxpath', MARKER)
    const names = resolveNames(element)
    const current = locatorTarget(element)
    if (!current || typeof current.tagName !== 'string') {
      return { entries, tag: '', type: null, ...names, frameXPath: null, table: null }
    }

    const tagName = current.tagName.toLowerCase()
    const type = current.hasAttribute('type') ? current.getAttribute('type') : null
    state.tag = tagName
    state.type = type

    if (doc.getElementsByTagName(tagName).length === 1) {
      emit({ kind: 'css', family: 'tag', label: 'Unique TagName', attribute: null, expression: tagName })
    }

    let frame: string | null = null
    try {
      const frames = doc.querySelectorAll('iframe')
      if (frames.length > 0) frame = frameXPath(frames[0] as HTMLIFrameElement) || null
    } catch {
      frame = null
    }

    const attributes = Array.from(current.attributes)
    const previousSibling = current.previousElementSibling as HTMLElement | null
    for (const item of attributes) {
      try {
        if (item.value === MARKER || filterAttributesFromElement(item)) continue
        switch (item.name) {
          case 'id':
            emitIdLocators(current, tagName, emit)
            break
          case 'class':
            emitClassLocators(current, tagName, emit, collect)
            break
          case 'name':
            emitNameLocators(current, tagName, emit)
            break
          default:
            emitGenericAttribute(item, tagName, emit)
            break
        }
      } catch {
        // One malformed attribute must not drop the rest of the element's locators.
      }
    }

    if (previousSibling) {
      const sibling = previousSibling
      collect(() => addPreviousSibling(sibling, tagName), 'axes', null)
    }

    try {
      if (current.textContent && current.textContent.trim() !== '') {
        const textXPath = getTextBasedXPath(current, tagName)
        if (textXPath != null) {
          emit({
            kind: 'xpath',
            family: 'text',
            label: 'Text based XPath',
            attribute: null,
            expression: textXPath,
          })
        }
      }
    } catch {
      // Text matching is best effort.
    }

    if (tagName === 'input' || tagName === 'textarea') {
      collect(() => findLabel(current, tagName), 'label', null)
    }

    collect(() => getParent(current, tagName), 'axes', null)

    let table: WebTableDetails | null = null
    try {
      if (current.closest('table')) {
        handleTable(current)
        table = state.webTableDetails
      }
    } catch {
      table = null
    }

    try {
      if (state.XPATHDATA.length < 3) {
        emit({
          kind: 'xpath',
          family: 'closest',
          label: 'Closest ID XPath',
          attribute: null,
          expression: getXPathWithPosition(current),
        })
      }
    } catch {
      // Positional fallback is only added when it can be computed.
    }

    try {
      const css = getLongCssPath(current)
      if (css.split('>').length < 5) {
        emit({ kind: 'css', family: 'closest', label: 'Closest ID CSS', attribute: null, expression: css })
      }
    } catch {
      // Positional CSS fallback is best effort.
    }

    return { entries, tag: tagName, type, ...names, frameXPath: frame, table }
  } finally {
    clearMarkers(doc)
    resetState(doc)
  }
}
