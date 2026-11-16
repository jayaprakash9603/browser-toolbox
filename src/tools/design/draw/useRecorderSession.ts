import { useEffect, useState } from 'react'

import { sendMessage } from '@/core/messaging'
import { RECORDER_SESSION_KEY } from '@/core/recorder/session'
import type { RecorderSession } from '@/core/recorder/types'

export function useRecorderSession(enabled = true): { session: RecorderSession | null; now: number } {
  const [session, setSession] = useState<RecorderSession | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!enabled) {
      setSession(null)
      return
    }
    let live = true
    const apply = (next: RecorderSession | null) => {
      if (live) setSession(next)
    }
    const read = async () => {
      setNow(Date.now())
      try {
        const stored = await chrome.storage.session.get(RECORDER_SESSION_KEY)
        apply((stored[RECORDER_SESSION_KEY] as RecorderSession | undefined) ?? null)
        return
      } catch {
        /* session storage can be missing in tests */
      }
      const result = await sendMessage<{ session: RecorderSession | null }>({ type: 'RECORDER_STATUS' })
      apply(result?.session ?? null)
    }
    void read()
    const onChanged: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
      if (area !== 'session' || !changes[RECORDER_SESSION_KEY]) return
      apply((changes[RECORDER_SESSION_KEY].newValue as RecorderSession | undefined) ?? null)
    }
    chrome.storage?.onChanged?.addListener(onChanged)
    const tick = window.setInterval(() => void read(), 400)
    return () => {
      live = false
      chrome.storage?.onChanged?.removeListener(onChanged)
      window.clearInterval(tick)
    }
  }, [enabled])

  return { session, now }
}
