import { useQuery } from '@tanstack/react-query'

import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Switch } from '@/shared/components/ui/switch'

type ModuleRow = {
  id: string
  name: string
  enabled: boolean
  core: boolean
  version: string
}

type FlagRow = {
  key: string
  description: string
  scope: string
  default: boolean
  effective?: boolean
}

export function ModulesFlagsPanel() {
  const admin = useAdminRequest()
  const modules = useQuery({
    queryKey: ['admin', 'modules'],
    queryFn: () => admin<ModuleRow[]>('/modules'),
  })
  const flags = useQuery({
    queryKey: ['admin', 'flags'],
    queryFn: () => admin<FlagRow[]>('/flags'),
  })

  if (modules.isLoading || flags.isLoading) {
    return <AppLoadingSkeleton variant="settings" label="Features" />
  }

  return (
    <div className="space-y-8">
      <section>
        <h3 className="mb-2 text-sm font-semibold">Modules</h3>
        <ul className="divide-y rounded-lg border text-sm">
          {(modules.data ?? []).map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span>
                <span className="font-medium">{row.name}</span>
                <span className="ml-2 text-xs text-muted-foreground">v{row.version}</span>
              </span>
              <Switch checked={row.enabled} disabled aria-label={`${row.id} enabled`} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Module enable/disable from the panel requires step-up; use the API for writes in this MVP
          view.
        </p>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold">Feature flags</h3>
        <ul className="divide-y rounded-lg border text-sm">
          {(flags.data ?? []).map((flag) => (
            <li key={flag.key} className="px-3 py-2">
              <p className="font-medium">{flag.key}</p>
              <p className="text-xs text-muted-foreground">{flag.description}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}