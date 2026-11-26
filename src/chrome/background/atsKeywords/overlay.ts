/**
 * In-page ATS keyword overlay, injected with `chrome.scripting.executeScript` into the originating
 * frame only. Runs in the extension's isolated world, so the host page cannot read its state or
 * call its listeners. Renders inside a closed shadow root with DOM APIs and `textContent` only.
 *
 * IMPORTANT: `executeScript` serializes this function's source. Everything it needs must live
 * inside the function body (no module-level constants, no imports at runtime), and only the
 * `sessionId` and `labels` arguments cross the boundary.
 */
import type { AtsOverlayLabels } from '@/core/ats-keywords/contract'

export function mountAtsOverlay(sessionId: string, labels: AtsOverlayLabels): boolean {
  const HOST_ID = 'bt-ats-keywords-host'
  const STALL_MS = 45000
  const CATEGORY_ORDER = ['technical_skill', 'tool', 'domain', 'qualification', 'other']

  type Mounted = { sessionId: string; dispose: () => void }
  const scope = window as unknown as { __btAtsKeywords?: Mounted }
  if (scope.__btAtsKeywords) {
    try {
      scope.__btAtsKeywords.dispose()
    } catch {
      /* previous overlay already gone */
    }
  }
  const stale = document.getElementById(HOST_ID)
  if (stale) stale.remove()

  const STYLE = [
    ':host { all: initial; }',
    '.panel { box-sizing: border-box; width: min(360px, calc(100vw - 32px)); max-height: 60vh; overflow: auto;',
    '  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #111827; background: #ffffff;',
    '  border: 1px solid #d1d5db; border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,0.18); padding: 12px; }',
    '@media (prefers-color-scheme: dark) { .panel { color: #f3f4f6; background: #1f2937; border-color: #4b5563; } }',
    '.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }',
    '.title { font-weight: 600; font-size: 14px; margin: 0; }',
    '.muted { color: #6b7280; font-size: 12px; margin: 4px 0 0; }',
    '.status { margin: 8px 0; font-size: 12px; }',
    '.group { margin-top: 10px; }',
    '.group h3 { font-size: 12px; font-weight: 600; margin: 0 0 4px; color: #374151; }',
    '@media (prefers-color-scheme: dark) { .group h3 { color: #d1d5db; } }',
    '.chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }',
    '.chip { display: inline-flex; align-items: center; gap: 4px; border: 1px solid #d1d5db; border-radius: 999px; padding: 2px 4px 2px 9px; }',
    '.chip span { overflow-wrap: anywhere; }',
    'button { font: inherit; cursor: pointer; border-radius: 8px; border: 1px solid #d1d5db; background: transparent; color: inherit; padding: 3px 8px; }',
    'button.primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }',
    'button.small { font-size: 11px; padding: 1px 6px; border-radius: 999px; }',
    'button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }',
    '.actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }',
    '.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }',
  ].join('\n')

  const host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'all: initial; position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;'
  const root = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = STYLE
  root.appendChild(style)

  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-labelledby', 'bt-ats-title')
  root.appendChild(panel)

  const header = document.createElement('div')
  header.className = 'row'
  const title = document.createElement('p')
  title.className = 'title'
  title.id = 'bt-ats-title'
  title.textContent = labels.title
  const closeTop = document.createElement('button')
  closeTop.type = 'button'
  closeTop.textContent = labels.close
  header.append(title, closeTop)
  panel.appendChild(header)

  const disclaimer = document.createElement('p')
  disclaimer.className = 'muted'
  disclaimer.textContent = labels.disclaimer
  panel.appendChild(disclaimer)

  const privacy = document.createElement('p')
  privacy.className = 'muted'
  privacy.textContent = labels.privacy
  panel.appendChild(privacy)

  const status = document.createElement('p')
  status.className = 'status'
  panel.appendChild(status)

  // Announces only state changes (start, done, error), never every keyword.
  const live = document.createElement('p')
  live.className = 'sr'
  live.setAttribute('aria-live', 'polite')
  panel.appendChild(live)

  const groups = document.createElement('div')
  panel.appendChild(groups)

  const actions = document.createElement('div')
  actions.className = 'actions'
  const copyAllButton = document.createElement('button')
  copyAllButton.type = 'button'
  copyAllButton.textContent = labels.copyAll
  const stopButton = document.createElement('button')
  stopButton.type = 'button'
  stopButton.textContent = labels.stop
  const retryButton = document.createElement('button')
  retryButton.type = 'button'
  retryButton.className = 'primary'
  retryButton.textContent = labels.retry
  const closeBottom = document.createElement('button')
  closeBottom.type = 'button'
  closeBottom.textContent = labels.close
  actions.append(copyAllButton, stopButton, retryButton, closeBottom)
  panel.appendChild(actions)

  const seen: Record<string, boolean> = {}
  const keywords: string[] = []
  const lists: Record<string, HTMLUListElement> = {}
  let state: 'connecting' | 'streaming' | 'done' | 'error' | 'cancelled' | 'stalled' = 'connecting'
  let errorMessage = ''
  let timer: number | undefined

  function render(): void {
    const count = keywords.length
    const pending = state === 'connecting' || state === 'streaming'
    if (state === 'connecting') status.textContent = labels.connecting
    else if (state === 'streaming') status.textContent = count + ' ' + labels.keywordsFound
    else if (state === 'done') status.textContent = count + ' ' + labels.keywordsFound + ' · ' + labels.done
    else if (state === 'error') status.textContent = errorMessage
    else if (state === 'cancelled') status.textContent = labels.cancelled
    else status.textContent = labels.stalled
    stopButton.hidden = !pending
    retryButton.hidden = !(state === 'error' || state === 'stalled' || state === 'cancelled')
    copyAllButton.hidden = count === 0
  }

  function announce(text: string): void {
    live.textContent = text
  }

  function arm(): void {
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
    if (state === 'connecting' || state === 'streaming') {
      timer = window.setTimeout(() => {
        state = 'stalled'
        render()
        announce(labels.stalled)
      }, STALL_MS)
    }
  }

  function disarm(): void {
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
  }

  function clearKeywords(): void {
    keywords.length = 0
    for (const key of Object.keys(seen)) delete seen[key]
    for (const key of Object.keys(lists)) {
      lists[key].remove()
      delete lists[key]
    }
  }

  function categoryList(category: string): HTMLUListElement {
    const existing = lists[category]
    if (existing) return existing
    const group = document.createElement('div')
    group.className = 'group'
    const heading = document.createElement('h3')
    const label = (labels.categories as Record<string, string>)[category] || category
    heading.textContent = label
    const list = document.createElement('ul')
    list.className = 'chips'
    list.setAttribute('aria-label', label)
    group.append(heading, list)
    // Keep groups in a stable category order regardless of arrival order.
    const index = CATEGORY_ORDER.indexOf(category)
    let inserted = false
    for (const next of CATEGORY_ORDER.slice(index + 1)) {
      const sibling = lists[next]
      if (sibling && sibling.parentElement) {
        groups.insertBefore(group, sibling.parentElement)
        inserted = true
        break
      }
    }
    if (!inserted) groups.appendChild(group)
    lists[category] = list
    return list
  }

  function addKeyword(text: string, category: string): void {
    const key = text.toLowerCase()
    if (seen[key]) return
    seen[key] = true
    keywords.push(text)
    const chip = document.createElement('li')
    chip.className = 'chip'
    const label = document.createElement('span')
    label.textContent = text
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'small'
    copy.textContent = labels.copy
    copy.setAttribute('aria-label', labels.copy + ': ' + text)
    copy.addEventListener('click', () => {
      void copyText(text, copy)
    })
    chip.append(label, copy)
    categoryList(category).appendChild(chip)
  }

  function copyText(text: string, button: HTMLButtonElement | null): Promise<void> {
    const clipboard = navigator.clipboard
    if (!clipboard) return Promise.resolve()
    return clipboard
      .writeText(text)
      .then(() => {
        if (button) {
          const original = button.textContent
          button.textContent = labels.copied
          window.setTimeout(() => {
            button.textContent = original
          }, 1200)
        }
      })
      .catch(() => {
        /* clipboard blocked by the page; the text stays visible to copy manually */
      })
  }

  function apply(event: Record<string, unknown>): void {
    const kind = event.kind
    if (kind === 'status') {
      if (state !== 'streaming') state = event.phase === 'connecting' ? 'connecting' : 'streaming'
    } else if (kind === 'keyword') {
      state = 'streaming'
      addKeyword(String(event.text || ''), String(event.category || 'other'))
    } else if (kind === 'complete') {
      state = 'done'
      disarm()
      announce(keywords.length + ' ' + labels.keywordsFound + ' · ' + labels.done)
      if (keywords.length === 0) {
        const empty = document.createElement('p')
        empty.className = 'muted'
        empty.textContent = labels.empty
        groups.appendChild(empty)
      }
    } else if (kind === 'error') {
      state = 'error'
      errorMessage = String(event.message || labels.interrupted)
      disarm()
      announce(errorMessage)
    } else if (kind === 'cancelled') {
      state = 'cancelled'
      disarm()
      announce(labels.cancelled)
    } else if (kind === 'reset') {
      clearKeywords()
      groups.textContent = ''
      state = 'connecting'
      arm()
    } else if (kind === 'dismiss') {
      dispose()
      return
    }
    if (state === 'streaming' || state === 'connecting') arm()
    render()
  }

  function act(action: string): void {
    void chrome.runtime
      .sendMessage({ type: 'ATS_OVERLAY_ACTION', sessionId: sessionId, action: action })
      .catch(() => {
        /* service worker asleep or session gone */
      })
  }

  const listener = (message: unknown): boolean => {
    if (!message || typeof message !== 'object') return false
    const data = message as { type?: unknown; sessionId?: unknown; event?: unknown }
    if (data.type !== 'ATS_OVERLAY_EVENT' || data.sessionId !== sessionId) return false
    if (!data.event || typeof data.event !== 'object') return false
    apply(data.event as Record<string, unknown>)
    return false
  }

  function dispose(): void {
    disarm()
    chrome.runtime.onMessage.removeListener(listener)
    host.remove()
    if (scope.__btAtsKeywords && scope.__btAtsKeywords.sessionId === sessionId) {
      delete scope.__btAtsKeywords
    }
  }

  const close = (): void => {
    act('close')
    dispose()
  }

  closeTop.addEventListener('click', close)
  closeBottom.addEventListener('click', close)
  stopButton.addEventListener('click', () => act('stop'))
  retryButton.addEventListener('click', () => {
    act('retry')
  })
  copyAllButton.addEventListener('click', () => {
    void copyText(keywords.join('\n'), copyAllButton)
  })
  panel.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape') close()
  })

  chrome.runtime.onMessage.addListener(listener)
  scope.__btAtsKeywords = { sessionId: sessionId, dispose: dispose }
  document.documentElement.appendChild(host)
  render()
  arm()
  return true
}
