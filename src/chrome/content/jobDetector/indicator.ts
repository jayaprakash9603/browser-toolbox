import type { ApplicationProgressState } from '@/core/jobDetection/types'

export interface IndicatorViewModel {
  visible: boolean
  tone: 'neutral' | 'progress' | 'watching' | 'success' | 'warning' | 'error'
  state: ApplicationProgressState
  headline: string
  subtitle: string
  detail?: string
  confidence?: number
  progressPercent?: number
  applicationId?: string | null
  showSaveJob?: boolean
  showConfirmPrompt?: boolean
  showOpenPanel?: boolean
  queuedOffline?: boolean
}

export interface IndicatorCallbacks {
  onSaveJob: () => void
  onConfirmApplied: () => void
  onSaveDraft: () => void
  onOpenPanel: (applicationId?: string | null) => void
  onDismiss: () => void
}

const HOST_ID = 'bt-job-detector-pill-host'

const STYLES = `
:host {
  all: initial;
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483640;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  color: #0f172a;
}
.card {
  width: 312px;
  max-width: calc(100vw - 32px);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.94);
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.25);
  box-shadow: 0 12px 32px rgba(2, 6, 23, 0.35), 0 2px 8px rgba(2, 6, 23, 0.2);
  backdrop-filter: blur(12px);
  padding: 11px 13px;
  font-size: 12.5px;
  line-height: 1.4;
  transition: transform 160ms ease, opacity 160ms ease;
}
.card[data-tone="success"] { border-color: rgba(34, 197, 94, 0.55); }
.card[data-tone="warning"] { border-color: rgba(245, 158, 11, 0.6); }
.card[data-tone="error"] { border-color: rgba(239, 68, 68, 0.6); }
.card[data-tone="watching"] { border-color: rgba(59, 130, 246, 0.6); }
.row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.badge-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  background: #38bdf8;
}
.card[data-tone="success"] .dot { background: #22c55e; }
.card[data-tone="warning"] .dot { background: #f59e0b; }
.card[data-tone="error"] .dot { background: #ef4444; }
.card[data-tone="watching"] .dot {
  background: #60a5fa;
  animation: bt-pulse 1.1s infinite ease-in-out;
}
@keyframes bt-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.45); opacity: 0.45; }
}
.title {
  font-weight: 600;
  font-size: 12.5px;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: #cbd5e1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.detail {
  margin-top: 4px;
  font-size: 11px;
  color: #94a3b8;
}
.bar-track {
  margin-top: 7px;
  height: 4px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.22);
  overflow: hidden;
}
.bar-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #38bdf8, #818cf8);
  transition: width 220ms ease;
}
.card[data-tone="success"] .bar-fill { background: linear-gradient(90deg, #22c55e, #4ade80); }
.close {
  border: none;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
  padding: 2px 4px;
  font-size: 14px;
  line-height: 1;
  border-radius: 6px;
}
.close:hover { color: #f8fafc; background: rgba(148, 163, 184, 0.18); }
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}
.btn {
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(30, 41, 59, 0.85);
  color: #f1f5f9;
  font-size: 11.5px;
  font-weight: 500;
  padding: 4px 9px;
  border-radius: 7px;
  cursor: pointer;
}
.btn:hover { background: rgba(51, 65, 85, 0.95); }
.btn-primary {
  background: #2563eb;
  border-color: #3b82f6;
  color: #ffffff;
}
.btn-primary:hover { background: #1d4ed8; }
.btn-success {
  background: #16a34a;
  border-color: #22c55e;
  color: #ffffff;
}
.btn-success:hover { background: #15803d; }
.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 10.5px;
  color: #94a3b8;
}
.pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  color: #e2e8f0;
  font-weight: 500;
}
`

export class JobDetectorIndicator {
  private host: HTMLDivElement | null = null
  private container: HTMLDivElement | null = null
  private dismissedForUrl: string | null = null
  private readonly callbacks: IndicatorCallbacks

  constructor(callbacks: IndicatorCallbacks) {
    this.callbacks = callbacks
  }

  resetDismissForUrl(url: string): void {
    if (this.dismissedForUrl !== url) {
      this.dismissedForUrl = null
    }
  }

  hide(): void {
    if (this.host) {
      this.host.remove()
      this.host = null
      this.container = null
    }
  }

  render(model: IndicatorViewModel, currentUrl: string): void {
    if (!model.visible || this.dismissedForUrl === currentUrl) {
      this.hide()
      return
    }
    this.ensureMounted()
    if (!this.container) return

    this.container.innerHTML = ''
    const card = document.createElement('div')
    card.className = 'card'
    card.dataset.tone = model.tone

    const row = document.createElement('div')
    row.className = 'row'

    const left = document.createElement('div')
    left.className = 'badge-wrap'

    const dot = document.createElement('span')
    dot.className = 'dot'
    left.appendChild(dot)

    const textWrap = document.createElement('div')
    textWrap.style.minWidth = '0'

    const title = document.createElement('div')
    title.className = 'title'
    title.textContent = model.headline
    textWrap.appendChild(title)

    const sub = document.createElement('div')
    sub.className = 'sub'
    sub.textContent = model.subtitle
    textWrap.appendChild(sub)

    left.appendChild(textWrap)
    row.appendChild(left)

    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'close'
    closeBtn.setAttribute('aria-label', 'Dismiss job tracker indicator')
    closeBtn.textContent = '×'
    closeBtn.addEventListener('click', () => {
      this.dismissedForUrl = currentUrl
      this.hide()
      this.callbacks.onDismiss()
    })
    row.appendChild(closeBtn)
    card.appendChild(row)

    if (model.detail) {
      const detail = document.createElement('div')
      detail.className = 'detail'
      detail.textContent = model.detail
      card.appendChild(detail)
    }

    if (typeof model.progressPercent === 'number') {
      const track = document.createElement('div')
      track.className = 'bar-track'
      const fill = document.createElement('div')
      fill.className = 'bar-fill'
      fill.style.width = `${Math.max(6, Math.min(100, model.progressPercent))}%`
      track.appendChild(fill)
      card.appendChild(track)
    }

    if (typeof model.confidence === 'number' || model.queuedOffline) {
      const meta = document.createElement('div')
      meta.className = 'meta-row'
      const leftMeta = document.createElement('span')
      leftMeta.textContent = model.queuedOffline
        ? 'Backend offline · queued safely'
        : 'Job Assistant Tracker'
      meta.appendChild(leftMeta)
      if (typeof model.confidence === 'number') {
        const pill = document.createElement('span')
        pill.className = 'pill'
        pill.textContent = `${model.confidence}% confidence`
        meta.appendChild(pill)
      }
      card.appendChild(meta)
    }

    const actions = document.createElement('div')
    actions.className = 'actions'

    if (model.showConfirmPrompt) {
      const confirmBtn = document.createElement('button')
      confirmBtn.type = 'button'
      confirmBtn.className = 'btn btn-success'
      confirmBtn.textContent = 'Confirm Applied'
      confirmBtn.addEventListener('click', () => this.callbacks.onConfirmApplied())
      actions.appendChild(confirmBtn)

      const draftBtn = document.createElement('button')
      draftBtn.type = 'button'
      draftBtn.className = 'btn'
      draftBtn.textContent = 'Save as Draft'
      draftBtn.addEventListener('click', () => this.callbacks.onSaveDraft())
      actions.appendChild(draftBtn)
    } else if (model.showSaveJob) {
      const saveBtn = document.createElement('button')
      saveBtn.type = 'button'
      saveBtn.className = 'btn btn-primary'
      saveBtn.textContent = 'Save Job'
      saveBtn.addEventListener('click', () => this.callbacks.onSaveJob())
      actions.appendChild(saveBtn)
    }

    if (model.showOpenPanel) {
      const openBtn = document.createElement('button')
      openBtn.type = 'button'
      openBtn.className = 'btn btn-primary'
      openBtn.textContent = 'View Application'
      openBtn.addEventListener('click', () => this.callbacks.onOpenPanel(model.applicationId))
      actions.appendChild(openBtn)
    }

    if (actions.childElementCount > 0) {
      card.appendChild(actions)
    }

    this.container.appendChild(card)
  }

  private ensureMounted(): void {
    if (this.host && document.documentElement.contains(this.host)) return
    const existing = document.getElementById(HOST_ID)
    if (existing) existing.remove()
    const host = document.createElement('div')
    host.id = HOST_ID
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = STYLES
    const container = document.createElement('div')
    shadow.appendChild(style)
    shadow.appendChild(container)
    ;(document.body || document.documentElement).appendChild(host)
    this.host = host
    this.container = container
  }
}
