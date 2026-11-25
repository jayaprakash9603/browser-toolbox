import { ClipboardCopyIcon, RefreshCwIcon, TerminalIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'

import type { BackendPublicState } from '@/core/backend'
import {
  LOCAL_BACKEND_START_COMMAND,
  formatDiagnosticTime,
  isLocalBackendUrl,
} from '@/features/backend/localDev'
import { sendMessage } from '@/core/messaging'
import { Button } from '@/shared/components/ui/button'
import { useToast } from '@/shared/components/toast/useToast'

const AUTO_RETRY_MS = 5_000

export function LocalBackendPanel({
  state,
  candidateUrl,
  onRefresh,
}: {
  state: BackendPublicState
  candidateUrl: string
  onRefresh: () => Promise<void>
}) {
  const toast = useToast()
  const url = state.settings.baseUrl ?? candidateUrl
  const isLocal = isLocalBackendUrl(url)
  const watchingRef = useRef(false)

  const needsWatch =
    isLocal &&
    Boolean(state.settings.baseUrl) &&
    (state.connection === 'degraded' || state.connection === 'connecting')

  useEffect(() => {
    if (!needsWatch) {
      watchingRef.current = false
      return
    }
    watchingRef.current = true
    const tick = () => {
      if (!watchingRef.current) return
      void sendMessage({ type: 'BACKEND_RETRY' }).then(() => onRefresh())
    }
    const id = window.setInterval(tick, AUTO_RETRY_MS)
    void tick()
    return () => {
      watchingRef.current = false
      window.clearInterval(id)
    }
  }, [needsWatch, onRefresh])

  if (!isLocal) return null

  if (!state.settings.baseUrl) {
    return (
      <div className="px-4 py-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Local URL detected ({url}). Use <strong className="font-medium text-foreground">Save &amp; connect</strong>,
          then run{' '}
          <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px]">{LOCAL_BACKEND_START_COMMAND}</code>{' '}
          from the repo root.
        </p>
      </div>
    )
  }

  const copyStart = async () => {
    try {
      await navigator.clipboard.writeText(LOCAL_BACKEND_START_COMMAND)
      toast.show('Copied start command. Run it from the repo root in a terminal.', { variant: 'success' })
    } catch {
      toast.show(LOCAL_BACKEND_START_COMMAND, { variant: 'info' })
    }
  }

  const retryNow = () => {
    void sendMessage({ type: 'BACKEND_RETRY' }).then(() => onRefresh())
  }

  const { diagnostics } = state

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <TerminalIcon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">Local backend</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            The extension cannot start Docker or Python. Run the script from your project folder. API logs appear in the
            Windows Terminal tab titled <strong className="font-medium text-foreground">Browser Toolbox API</strong>.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-medium">Start command</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 rounded-md bg-muted px-2.5 py-2 font-mono text-[11px] leading-relaxed break-all">
            {LOCAL_BACKEND_START_COMMAND}
          </code>
          <Button type="button" size="sm" variant="secondary" className="h-9 shrink-0 gap-1.5" onClick={() => void copyStart()}>
            <ClipboardCopyIcon className="size-3.5" />
            Copy
          </Button>
        </div>
      </div>

      {needsWatch ? (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
          Waiting for the API at {url}. Retrying every {AUTO_RETRY_MS / 1000}s — this page will flip to Connected when
          the server is up.
        </p>
      ) : null}

      {diagnostics.lastError ? (
        <p className="rounded-lg bg-destructive/8 px-3 py-2.5 text-xs leading-relaxed text-destructive">
          {diagnostics.lastError}
        </p>
      ) : null}

      <div>
        <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5" onClick={retryNow}>
          <RefreshCwIcon className="size-3.5" />
          Retry now
        </Button>
      </div>

      {diagnostics.log.length ? (
        <div className="max-h-44 overflow-y-auto rounded-lg bg-muted/70 px-3 py-2.5 font-mono text-[11px] leading-6">
          {diagnostics.log.map((entry) => (
            <div
              key={`${entry.at}-${entry.message}`}
              className={
                entry.level === 'error'
                  ? 'text-destructive'
                  : entry.level === 'warn'
                    ? 'text-amber-800 dark:text-amber-200'
                    : 'text-muted-foreground'
              }
            >
              [{formatDiagnosticTime(entry.at)}] {entry.message}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Connection log will appear here after Save &amp; connect or retry.
        </p>
      )}
    </div>
  )
}