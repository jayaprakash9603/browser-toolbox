import { Link } from '@/app/router'
import type { BackendConnectionStatus } from '@/core/registry/availability'
import { useBackend } from '@/features/backend/hooks'
import { LoaderCircleIcon } from 'lucide-react'

const LABEL: Record<BackendConnectionStatus, string> = {
  unconfigured: 'Backend not connected',
  connecting: 'Connecting to backend…',
  connected_unauthenticated: 'Backend online — sign in below',
  authenticated: 'Signed in to backend',
  degraded: 'Backend unreachable',
}

function toneClass(connection: BackendConnectionStatus): string {
  switch (connection) {
    case 'authenticated':
    case 'connected_unauthenticated':
      return 'border-emerald-500/25 bg-emerald-500/8'
    case 'connecting':
      return 'border-amber-500/30 bg-amber-500/8'
    case 'degraded':
      return 'border-destructive/30 bg-destructive/8'
    default:
      return 'border-border bg-muted/40'
  }
}

function dotClass(connection: BackendConnectionStatus): string {
  switch (connection) {
    case 'authenticated':
    case 'connected_unauthenticated':
      return 'bg-emerald-500'
    case 'connecting':
      return 'bg-amber-500 animate-pulse'
    case 'degraded':
      return 'bg-destructive'
    default:
      return 'bg-muted-foreground'
  }
}

export function BackendConnectionIndicator() {
  const { state } = useBackend()
  const { connection, settings } = state
  const needsSetup =
    !settings.baseUrl || connection === 'unconfigured' || connection === 'degraded' || connection === 'connecting'

  return (
    <div
      className={`flex flex-col gap-2 rounded-xl border px-4 py-3 ${toneClass(connection)}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium">
        {connection === 'connecting' ? (
          <LoaderCircleIcon className="size-4 shrink-0 animate-spin text-amber-600" aria-hidden />
        ) : (
          <span className={`size-2.5 shrink-0 rounded-full ${dotClass(connection)}`} aria-hidden />
        )}
        <span>{LABEL[connection]}</span>
      </div>
      {settings.baseUrl ? (
        <span className="truncate rounded-md bg-background/70 px-2 py-1 font-mono text-[11px] text-muted-foreground">
          {settings.baseUrl}
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">No backend URL saved yet.</span>
      )}
      {needsSetup ? (
        <Link
          to="/settings#integrations"
          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
        >
          Open Integrations → Save &amp; connect
        </Link>
      ) : null}
    </div>
  )
}