import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useBackendContext } from '@/features/backend/BackendContext'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'

type AccountRow = {
  id: string
  address: string
  provider: string
  last_sync_at: string | null
}

function useEmailRequest() {
  const { request } = useBackendContext()
  return async <T,>(path: string, init?: { method?: string; json?: unknown }) => {
    const result = await request({
      path: `/api/v1/email${path}`,
      method: (init?.method as 'GET' | 'POST' | 'PATCH' | 'DELETE') ?? 'GET',
      json: init?.json,
    })
    if (!result) throw new Error('Backend is not connected.')
    if (result.status >= 400) throw new Error(`Email API failed (${result.status})`)
    return JSON.parse(result.body || 'null') as T
  }
}

export function EmailAccountsSection() {
  const email = useEmailRequest()
  const client = useQueryClient()
  const accounts = useQuery({
    queryKey: ['email', 'accounts'],
    queryFn: () => email<AccountRow[]>('/accounts'),
  })
  const connect = useMutation({
    mutationFn: (input: { address: string; access_token: string }) =>
      email<AccountRow>('/accounts', {
        method: 'POST',
        json: { address: input.address, access_token: input.access_token },
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['email'] }),
  })
  const sync = useMutation({
    mutationFn: (accountId: string) => email(`/accounts/${accountId}/sync`, { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['email'] }),
  })

  return (
    <section className="space-y-3 rounded-lg border border-border/60 p-3">
      <div>
        <h3 className="text-sm font-semibold">Email sync</h3>
        <p className="text-xs text-muted-foreground">
          Dev: blur the address field after typing your email — a stub token is sent. Production: OAuth/IMAP per{' '}
          <code className="text-[11px]">docs/backend/EMAIL_SETUP.md</code> (Gmail, Graph, or IMAP app password).
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <Label htmlFor="email-address">Address</Label>
          <Input
            id="email-address"
            type="email"
            placeholder="you@example.com"
            onBlur={(event) => {
              const address = event.target.value.trim()
              if (!address) return
              void connect.mutate({
                address,
                access_token: 'dev-stub-token',
              })
            }}
          />
        </div>
      </div>
      <ul className="space-y-2 text-sm">
        {(accounts.data ?? []).map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 rounded border border-border/40 p-2">
            <span>
              {row.address}
              {row.last_sync_at ? (
                <span className="ml-2 text-xs text-muted-foreground">synced</span>
              ) : null}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={sync.isPending}
              onClick={() => void sync.mutate(row.id)}
            >
              Sync now
            </Button>
          </li>
        ))}
      </ul>
      {accounts.isError ? (
        <p className="text-xs text-destructive">Enable the email module on your backend to connect accounts.</p>
      ) : null}
    </section>
  )
}