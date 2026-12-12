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
  host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;'
  const shadow = host.attachShadow({ mode: 'open' })

  const style = document.createElement('style')
  style.textContent = `
    .toast { box-sizing: border-box; display: flex; align-items: center; gap: 10px; max-width: min(420px, calc(100vw - 32px)); padding: 10px 8px 10px 12px; border-radius: 999px; background: rgb(15 23 42 / 0.94); color: #f8fafc; box-shadow: 0 10px 30px -8px rgb(0 0 0 / 0.45); font: 500 13px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif; animation: toast-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both; }
    .toast.leaving { animation: toast-out 180ms ease-in both; }
    .icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 22px; height: 22px; border-radius: 999px; background: #10b981; color: #ffffff; font-weight: 700; font-size: 12px; }
    .text { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
    .detail { color: #94a3b8; font-weight: 400; }
    .close { display: grid; place-items: center; flex: none; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 999px; background: transparent; color: #94a3b8; cursor: pointer; }
    .close:hover, .close:focus-visible { background: rgb(255 255 255 / 0.08); color: #f8fafc; outline: none; }
    .close svg { width: 12px; height: 12px; }
    @keyframes toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @keyframes toast-out { to { opacity: 0; transform: translateY(8px); } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `

  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = (paths: string[]) => {
    const element = document.createElementNS(svgNs, 'svg')
    element.setAttribute('viewBox', '0 0 24 24')
    element.setAttribute('fill', 'none')
    element.setAttribute('stroke', 'currentColor')
    element.setAttribute('stroke-width', '2.5')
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

  const icon = document.createElement('span')
  icon.className = 'icon'
  icon.textContent = '✓'

  const text = document.createElement('span')
  text.className = 'text'
  const title = document.createElement('span')
  title.textContent = heading
  const name = document.createElement('span')
  name.className = 'detail'
  name.textContent = ` · ${detail}`
  name.title = detail
  text.append(title, name)

  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'close'
  close.setAttribute('aria-label', dismissLabel)
  close.appendChild(svg(['M18 6L6 18', 'M6 6l12 12']))

  toast.append(icon, text, close)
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
