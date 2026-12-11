import { createLogger } from '@/core/logging'

const logger = createLogger('bookmarks-page-ui')

export interface FolderPromptText {
  title: string
  create: string
  cancel: string
}

export interface SavedToastText {
  heading: string
  dismiss: string
}

function renderFolderPrompt(defaultName: string, text: FolderPromptText): Promise<string | null> {
  return new Promise((resolve) => {
    const HOST_ID = 'one-panel-bookmark-folder-prompt'
    document.getElementById(HOST_ID)?.remove()

    const host = document.createElement('div')
    host.id = HOST_ID
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;'
    const shadow = host.attachShadow({ mode: 'open' })

    const style = document.createElement('style')
    style.textContent = `
      .scrim { position: fixed; inset: 0; display: grid; place-items: center; background: rgba(15, 23, 42, 0.32); font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; }
      .card { box-sizing: border-box; width: min(340px, calc(100vw - 32px)); padding: 16px; border-radius: 14px; background: #ffffff; color: #111827; box-shadow: 0 20px 48px rgba(15, 23, 42, 0.28); display: grid; gap: 12px; }
      .title { margin: 0; font-size: 14px; font-weight: 600; }
      .input { box-sizing: border-box; width: 100%; height: 36px; padding: 0 10px; border: 1px solid #cbd5e1; border-radius: 8px; font: inherit; color: #111827; background: #ffffff; outline: none; }
      .input:focus { border-color: #4f46e5; box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.25); }
      .row { display: flex; justify-content: flex-end; gap: 8px; }
      .btn { height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid #cbd5e1; background: #ffffff; color: #111827; font: inherit; font-weight: 500; cursor: pointer; }
      .primary { border-color: #4f46e5; background: #4f46e5; color: #ffffff; }
    `

    const scrim = document.createElement('div')
    scrim.className = 'scrim'
    const form = document.createElement('form')
    form.className = 'card'
    const heading = document.createElement('p')
    heading.className = 'title'
    heading.textContent = text.title
    const input = document.createElement('input')
    input.className = 'input'
    input.type = 'text'
    input.value = defaultName
    input.maxLength = 120
    input.setAttribute('aria-label', text.title)
    const row = document.createElement('div')
    row.className = 'row'
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'btn'
    cancel.textContent = text.cancel
    const create = document.createElement('button')
    create.type = 'submit'
    create.className = 'btn primary'
    create.textContent = text.create

    row.append(cancel, create)
    form.append(heading, input, row)
    scrim.append(form)
    shadow.append(style, scrim)

    const finish = (value: string | null) => {
      document.removeEventListener('keydown', onKey, true)
      host.remove()
      resolve(value)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        finish(null)
      }
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault()
      finish(input.value.trim() || defaultName)
    })
    cancel.addEventListener('click', () => finish(null))
    scrim.addEventListener('mousedown', (event) => {
      if (event.target === scrim) finish(null)
    })
    document.addEventListener('keydown', onKey, true)

    ;(document.documentElement || document.body).appendChild(host)
    input.focus()
    input.select()
  })
}

function renderSavedToast(heading: string, detail: string, dismissLabel: string): void {
  const HOST_ID = 'one-panel-bookmark-toast'
  const DURATION_MS = 4000
  document.getElementById(HOST_ID)?.remove()

  const host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;'
  const shadow = host.attachShadow({ mode: 'open' })

  const style = document.createElement('style')
  style.textContent = `
    .toast { position: fixed; right: 16px; bottom: 16px; box-sizing: border-box; width: min(360px, calc(100vw - 32px)); display: grid; grid-template-columns: auto 1fr auto; align-items: start; gap: 12px; padding: 14px 12px 16px 14px; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; background: #111827; color: #f8fafc; box-shadow: 0 16px 40px rgba(2, 6, 23, 0.35); font: 13px/1.4 system-ui, -apple-system, 'Segoe UI', sans-serif; pointer-events: auto; animation: toast-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both; overflow: hidden; }
    .toast.leaving { animation: toast-out 180ms ease-in both; }
    .icon { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 999px; background: rgba(34, 197, 94, 0.16); color: #4ade80; }
    .icon svg { width: 16px; height: 16px; }
    .text { min-width: 0; }
    .title { margin: 0; font-size: 13px; font-weight: 600; letter-spacing: -0.01em; }
    .detail { margin: 2px 0 0; color: #cbd5e1; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .close { display: grid; place-items: center; width: 24px; height: 24px; margin: -4px -4px 0 0; padding: 0; border: 0; border-radius: 6px; background: transparent; color: #94a3b8; cursor: pointer; }
    .close:hover, .close:focus-visible { background: rgba(255, 255, 255, 0.08); color: #f8fafc; outline: none; }
    .close svg { width: 14px; height: 14px; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: #4ade80; transform-origin: left; animation: toast-timer ${DURATION_MS}ms linear forwards; }
    .toast:hover .bar { animation-play-state: paused; }
    @keyframes toast-in { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: none; } }
    @keyframes toast-out { to { opacity: 0; transform: translateY(8px) scale(0.98); } }
    @keyframes toast-timer { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    @media (prefers-reduced-motion: reduce) { .toast, .bar { animation: none; } .bar { display: none; } }
  `

  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = (paths: string[]) => {
    const element = document.createElementNS(svgNs, 'svg')
    element.setAttribute('viewBox', '0 0 24 24')
    element.setAttribute('fill', 'none')
    element.setAttribute('stroke', 'currentColor')
    element.setAttribute('stroke-width', '2')
    element.setAttribute('stroke-linecap', 'round')
    element.setAttribute('stroke-linejoin', 'round')
    element.setAttribute('aria-hidden', 'true')
    for (const d of paths) {
      const path = document.createElementNS(svgNs, 'path')
      path.setAttribute('d', d)
      element.appendChild(path)
    }
    return element
  }

  const toast = document.createElement('div')
  toast.className = 'toast'
  toast.setAttribute('role', 'status')
  toast.setAttribute('aria-live', 'polite')

  const icon = document.createElement('div')
  icon.className = 'icon'
  icon.appendChild(svg(['M20 6L9 17l-5-5']))

  const text = document.createElement('div')
  text.className = 'text'
  const title = document.createElement('p')
  title.className = 'title'
  title.textContent = heading
  const name = document.createElement('p')
  name.className = 'detail'
  name.textContent = detail
  name.title = detail
  text.append(title, name)

  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'close'
  close.setAttribute('aria-label', dismissLabel)
  close.appendChild(svg(['M18 6L6 18', 'M6 6l12 12']))

  const bar = document.createElement('div')
  bar.className = 'bar'

  toast.append(icon, text, close, bar)
  shadow.append(style, toast)

  let timer = 0
  const dismiss = () => {
    window.clearTimeout(timer)
    toast.classList.add('leaving')
    window.setTimeout(() => host.remove(), 180)
  }
  close.addEventListener('click', dismiss)
  timer = window.setTimeout(dismiss, DURATION_MS)

  ;(document.documentElement || document.body).appendChild(host)
}

export async function promptBookmarkFolderName(
  tabId: number | undefined,
  defaultName: string,
  text: FolderPromptText,
): Promise<string | null | undefined> {
  if (tabId == null) return undefined
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: renderFolderPrompt,
      args: [defaultName, text],
    })
    const value = result?.result
    if (value === null) return null
    if (typeof value === 'string') return value
    return undefined
  } catch (error) {
    logger.warn('folder name prompt unavailable on this page', error)
    return undefined
  }
}

export async function showBookmarkSavedToast(
  tabId: number | undefined,
  detail: string,
  text: SavedToastText,
): Promise<void> {
  if (tabId == null || !detail) return
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: renderSavedToast,
      args: [text.heading, detail, text.dismiss],
    })
  } catch (error) {
    logger.debug('saved toast unavailable on this page', error)
  }
}
