import { useCallback, useEffect, useRef, useState } from 'react'

import { useDebounceCallback } from '@excaliself/hooks/use-debounce-callback'

const DEBOUNCE_MS = 300
const SAVED_INDICATOR_MS = 2000

export type SaveOutcome = 'saved' | 'skipped'

type Options<TData, TPayload> = {
  toPayload: (data: TData) => TPayload
  getSignature: (payload: TPayload) => string
  onSave: (payload: TPayload) => Promise<SaveOutcome>
  skipInitialChange?: boolean
  paused?: boolean
  onError?: (error: unknown) => void
}

/**
 * Debounced autosave with signature dedupe. Copied from the Draw tool's hook so the Draw
 * implementation stays untouched; keep the two in sync only when behavior must change in both.
 */
export function useAutoSave<TData, TPayload>({
  toPayload,
  getSignature,
  onSave,
  skipInitialChange = false,
  paused = false,
  onError,
}: Options<TData, TPayload>) {
  const handlersRef = useRef({ toPayload, getSignature, onSave, onError })
  const pausedRef = useRef(paused)
  useEffect(() => {
    handlersRef.current = { toPayload, getSignature, onSave, onError }
  }, [toPayload, getSignature, onSave, onError])
  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const initializedRef = useRef(false)
  const lastSavedSigRef = useRef<string | null>(null)
  const pendingSigRef = useRef<string | null>(null)
  const latestDataRef = useRef<TData | null>(null)
  const performSaveRef = useRef<(data: TData) => void>(() => undefined)
  const inFlightRef = useRef<Promise<SaveOutcome | void> | null>(null)

  const performSave = useCallback((data: TData) => {
    const payload = handlersRef.current.toPayload(data)
    const sig = handlersRef.current.getSignature(payload)
    if (sig === lastSavedSigRef.current || sig === pendingSigRef.current) return
    pendingSigRef.current = sig
    setSaving(true)
    const settled = handlersRef.current
      .onSave(payload)
      .then((result) => {
        if (result === 'saved') {
          lastSavedSigRef.current = sig
          setSaved(true)
        }
        const latest = latestDataRef.current
        if (latest != null && !pausedRef.current) performSaveRef.current(latest)
        return result
      })
      .catch((error: unknown) => {
        handlersRef.current.onError?.(error)
      })
      .finally(() => {
        if (pendingSigRef.current === sig) pendingSigRef.current = null
        setSaving(false)
      })
    inFlightRef.current = settled
  }, [])
  useEffect(() => {
    performSaveRef.current = performSave
  }, [performSave])

  const { run: runDebouncedSave, flush: flushDebouncedSave } = useDebounceCallback(
    performSave,
    DEBOUNCE_MS,
  )

  const flush = useCallback(async () => {
    flushDebouncedSave()
    const latest = latestDataRef.current
    if (latest != null && initializedRef.current && !pausedRef.current) performSave(latest)
    let awaited: Promise<SaveOutcome | void> | null = null
    while (inFlightRef.current && inFlightRef.current !== awaited) {
      awaited = inFlightRef.current
      await awaited
    }
  }, [flushDebouncedSave, performSave])

  const handleChange = useCallback(
    (data: TData) => {
      latestDataRef.current = data
      if (!initializedRef.current) {
        initializedRef.current = true
        if (skipInitialChange) {
          lastSavedSigRef.current = handlersRef.current.getSignature(
            handlersRef.current.toPayload(data),
          )
          return
        }
      }
      if (pausedRef.current) return
      runDebouncedSave(data)
    },
    [runDebouncedSave, skipInitialChange],
  )

  useEffect(() => {
    if (paused) return
    const latest = latestDataRef.current
    if (initializedRef.current && latest != null) runDebouncedSave(latest)
  }, [paused, runDebouncedSave])

  useEffect(() => {
    if (!saved) return
    const id = window.setTimeout(() => setSaved(false), SAVED_INDICATOR_MS)
    return () => window.clearTimeout(id)
  }, [saved])

  useEffect(() => () => flushDebouncedSave(), [flushDebouncedSave])

  return { saving, saved, handleChange, flush }
}
