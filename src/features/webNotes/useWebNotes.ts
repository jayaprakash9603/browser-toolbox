import { useCallback, useEffect, useState } from 'react'

import {
  loadAllPageRecords,
  loadWebNoteSettings,
  updateWebNoteSettings,
  watchWebNotes,
  type WebNotePageRecord,
  type WebNoteSettings,
} from '@/core/webNotes'

async function readWebNotes(): Promise<{ settings: WebNoteSettings; pages: WebNotePageRecord[] }> {
  const [settings, pages] = await Promise.all([loadWebNoteSettings(), loadAllPageRecords()])
  return { settings, pages }
}

export function useWebNotes() {
  const [settings, setSettings] = useState<WebNoteSettings | null>(null)
  const [pages, setPages] = useState<WebNotePageRecord[]>([])

  const refresh = useCallback(async () => {
    const next = await readWebNotes()
    setSettings(next.settings)
    setPages(next.pages)
  }, [])

  useEffect(() => {
    let live = true
    void readWebNotes().then((next) => {
      if (!live) return
      setSettings(next.settings)
      setPages(next.pages)
    })
    const off = watchWebNotes(() => {
      void readWebNotes().then((next) => {
        if (!live) return
        setSettings(next.settings)
        setPages(next.pages)
      })
    })
    return () => {
      live = false
      off()
    }
  }, [])

  const patchSettings = useCallback(async (patch: Partial<WebNoteSettings>) => {
    const next = await updateWebNoteSettings((current) => ({ ...current, ...patch }))
    setSettings(next)
    return next
  }, [])

  return { settings, pages, refresh, patchSettings }
}
