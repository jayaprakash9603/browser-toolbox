import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import { Textarea } from '@/shared/components/ui/textarea'

type RuntimeConfig = {
  version: number
  effective: Record<string, unknown>
  overrides: Record<string, unknown>
}

type Revision = { id: number; created_at: string; summary: string }

export function RuntimePanel() {
  const admin = useAdminRequest()
  const [draft, setDraft] = useState('')
  const config = useQuery({
    queryKey: ['admin', 'runtime-config'],
    queryFn: () => admin<RuntimeConfig>('/runtime-config'),
  })
  const revisions = useQuery({
    queryKey: ['admin', 'runtime-revisions'],
    queryFn: () => admin<{ data: Revision[] }>('/runtime-config/revisions?limit=10'),
  })

  const applyPatch = async () => {
    try {
      const patch = JSON.parse(draft) as Record<string, unknown>
      await admin('/runtime-config', { method: 'PATCH', json: { patch } })
      await config.refetch()
      setDraft('')
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Invalid JSON')
    }
  }

  if (config.isLoading) return <AppLoadingSkeleton variant="settings" label="Runtime config" />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Config version <strong>{config.data?.version ?? '—'}</strong>
      </p>
      <pre className="max-h-48 overflow-auto rounded-lg border bg-muted/30 p-3 text-xs">
        {JSON.stringify(config.data?.effective ?? {}, null, 2)}
      </pre>
      <div className="space-y-2">
        <label className="text-xs font-medium">Patch (JSON object of keys)</label>
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={4}
          placeholder='{"modules.example.max_notes": 50}'
        />
        <Button type="button" size="sm" onClick={() => void applyPatch()}>
          Validate &amp; apply
        </Button>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Recent revisions</h3>
        <ul className="text-xs text-muted-foreground">
          {(revisions.data?.data ?? []).map((rev) => (
            <li key={rev.id}>
              #{rev.id} — {rev.summary || rev.created_at}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}