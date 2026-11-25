import { LoaderCircleIcon, PlugIcon } from 'lucide-react'

import { useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Link } from '@/app/router'
import { sendMessage } from '@/core/messaging'

const STATUS_LABEL: Record<string, string> = {
  unconfigured: 'Backend off',
  connecting: 'Connecting…',
  connected_unauthenticated: 'Backend online',
  degraded: 'Reconnecting…',
}

export function ConnectionPill() {
  const { state } = useBackend()
  const { connection, wasConnected, settings } = state

  if (connection === 'authenticated') return null
  if (connection === 'unconfigured' && !settings.baseUrl) return null
  if (connection === 'degraded' && !wasConnected) return null

  const retry = () => {
    void sendMessage({ type: 'BACKEND_RETRY' })
  }

  const Icon = connection === 'connecting' ? LoaderCircleIcon : PlugIcon

  if (connection === 'degraded') {
    return (
      <Button
        variant="outline"
        size="sm"
        className="h-[var(--density-control-h)] gap-1.5 px-2 font-normal text-muted-foreground"
        onClick={retry}
      >
        <Icon className="size-3.5 text-amber-600" />
        {STATUS_LABEL[connection]}
      </Button>
    )
  }

  return (
    <Button
      asChild
      variant="outline"
      size="sm"
      className="h-[var(--density-control-h)] gap-1.5 px-2 font-normal text-muted-foreground"
    >
      <Link to="/settings#integrations" className="inline-flex items-center gap-1.5">
        <Icon className={`size-3.5 ${connection === 'connecting' ? 'animate-spin' : ''}`} />
        {STATUS_LABEL[connection] ?? connection}
      </Link>
    </Button>
  )
}