export type ScamSignal = 'dialogs' | 'fullscreen' | 'keyboard' | 'history'

export const SCAM_SIGNAL_WINDOW_MS = 15_000
export const DIALOG_FLOOD_COUNT = 3
export const HISTORY_FLOOD_WINDOW_MS = 3_000
export const HISTORY_FLOOD_COUNT = 15
export const LOCKDOWN_MIN_SIGNALS = 2

function pruneOlderThan(times: number[], cutoff: number): void {
  while (times.length && times[0] < cutoff) times.shift()
}

/**
 * Tech-support lockers stack several tricks at once. One trick alone (a page with a chatty
 * alert, a legitimate keyboard lock in fullscreen, a fast single-page app) is not enough to
 * change the page: lockdown needs at least two distinct signals inside the window.
 */
export function createScamSignalTracker() {
  const dialogTimes: number[] = []
  const historyTimes: number[] = []
  const lastSeen = new Map<ScamSignal, number>()

  function mark(signal: ScamSignal, at: number): void {
    lastSeen.set(signal, at)
  }

  function activeSignals(at: number): ScamSignal[] {
    return [...lastSeen]
      .filter(([, seenAt]) => at - seenAt <= SCAM_SIGNAL_WINDOW_MS)
      .map(([signal]) => signal)
  }

  function dialogFlood(at: number): boolean {
    pruneOlderThan(dialogTimes, at - SCAM_SIGNAL_WINDOW_MS)
    return dialogTimes.length >= DIALOG_FLOOD_COUNT
  }

  return {
    recordDialog(at: number): boolean {
      dialogTimes.push(at)
      const flood = dialogFlood(at)
      if (flood) mark('dialogs', at)
      return flood
    },
    dialogFlood,
    recordHistoryPush(at: number): boolean {
      historyTimes.push(at)
      pruneOlderThan(historyTimes, at - HISTORY_FLOOD_WINDOW_MS)
      const flood = historyTimes.length >= HISTORY_FLOOD_COUNT
      if (flood) mark('history', at)
      return flood
    },
    mark,
    activeSignals,
    isLockdown(at: number): boolean {
      return activeSignals(at).length >= LOCKDOWN_MIN_SIGNALS
    },
  }
}
