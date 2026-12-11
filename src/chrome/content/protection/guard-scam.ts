/**
 * Page world, top frame, document_start. Breaks the tricks tech-support scam pages use to
 * "lock" the browser: endless alert/confirm loops, forced fullscreen fake error screens,
 * keyboard lock, and "Leave site?" traps.
 *
 * Each trick is restricted on its own only where it is clearly abusive: alert floods are
 * suppressed while they last, fullscreen without a user gesture is refused, and keyboard lock
 * outside fullscreen is refused. Full lockdown needs two distinct signals together. History
 * changes are observed but never blocked, because single-page apps depend on them.
 */
import { createScamSignalTracker, type ScamSignal } from '@/core/protection/scamSignals'

import { onIsolatedCommand, signalIsolated, userActivationActive } from './pageBridge'

type GuardedWindow = Window & { __toolboxScamGuard?: boolean }

const tracker = createScamSignalTracker()
let locked = false
const unloadHandlers: EventListenerOrEventListenerObject[] = []

function note(signal: ScamSignal): void {
  const now = Date.now()
  tracker.mark(signal, now)
  if (!locked && tracker.isLockdown(now)) lockdown()
}

function lockdown(): void {
  if (locked) return
  locked = true
  try {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  } catch {
    /* not in fullscreen */
  }
  try {
    ;(navigator as Navigator & { keyboard?: { unlock(): void } }).keyboard?.unlock()
  } catch {
    /* unsupported */
  }
  try {
    document.exitPointerLock?.()
  } catch {
    /* unsupported */
  }
  for (const handler of unloadHandlers) window.removeEventListener('beforeunload', handler)
  window.onbeforeunload = null
  signalIsolated('lockdown')
}

function patchDialogs(): void {
  const nativeAlert = window.alert.bind(window)
  const nativeConfirm = window.confirm.bind(window)
  const nativePrompt = window.prompt.bind(window)
  const allowed = (): boolean => {
    const now = Date.now()
    if (tracker.recordDialog(now)) note('dialogs')
    return !locked && !tracker.dialogFlood(now)
  }
  window.alert = (message?: unknown) => {
    if (allowed()) nativeAlert(message)
  }
  window.confirm = (message?: string) => (allowed() ? nativeConfirm(message) : false)
  window.prompt = (message?: string, defaultValue?: string) =>
    allowed() ? nativePrompt(message, defaultValue) : null
}

function patchFullscreen(): void {
  const proto = Element.prototype as Element & { webkitRequestFullscreen?: () => void }
  const native = proto.requestFullscreen
  if (!native) return
  proto.requestFullscreen = function (this: Element, options?: FullscreenOptions) {
    if (locked || !userActivationActive()) {
      note('fullscreen')
      return Promise.reject(new DOMException('Fullscreen blocked', 'NotAllowedError'))
    }
    return native.call(this, options)
  }
  if (proto.webkitRequestFullscreen) proto.webkitRequestFullscreen = proto.requestFullscreen
}

function patchKeyboardLock(): void {
  const keyboard = (navigator as Navigator & { keyboard?: { lock?: (keys?: string[]) => Promise<void> } })
    .keyboard
  if (!keyboard?.lock) return
  const native = keyboard.lock.bind(keyboard)
  keyboard.lock = (keys?: string[]) => {
    if (document.fullscreenElement && !locked) return native(keys)
    note('keyboard')
    return Promise.reject(new DOMException('Keyboard lock blocked', 'NotAllowedError'))
  }
}

function patchHistory(): void {
  const nativePush = history.pushState.bind(history)
  history.pushState = (data: unknown, unused: string, url?: string | URL | null) => {
    if (tracker.recordHistoryPush(Date.now())) note('history')
    nativePush(data, unused, url)
  }
}

function patchBeforeUnload(): void {
  const nativeAdd = window.addEventListener.bind(window)
  window.addEventListener = function (
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (!listener) return
    if (type === 'beforeunload') {
      if (locked) return
      unloadHandlers.push(listener)
    }
    nativeAdd(type, listener, options)
  } as typeof window.addEventListener
}

const guarded = window as GuardedWindow
if (!guarded.__toolboxScamGuard && window.top === window) {
  guarded.__toolboxScamGuard = true
  patchDialogs()
  patchFullscreen()
  patchKeyboardLock()
  patchHistory()
  patchBeforeUnload()
  onIsolatedCommand('lockdown', lockdown)
}
