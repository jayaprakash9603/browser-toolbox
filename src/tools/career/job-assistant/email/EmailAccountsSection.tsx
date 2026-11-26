import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  MailIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Switch } from '@/shared/components/ui/switch'

import {
  useConnectGmail,
  useEmailRequest,
  useEmailSyncStatus,
  useTriggerEmailSync,
} from '../api'

export function EmailAccountsSection() {
  const email = useEmailRequest()
  const client = useQueryClient()
  const statusQuery = useEmailSyncStatus()
  const connectGmail = useConnectGmail()
  const syncAll = useTriggerEmailSync()

  const [devAddress, setDevAddress] = useState('')
  const [showDevForm, setShowDevForm] = useState(false)
  const [gmailHint, setGmailHint] = useState<string | null>(null)
  const [awaitingGmail, setAwaitingGmail] = useState(false)

  const connectStub = useMutation({
    mutationFn: (input: { address: string; access_token: string }) =>
      email('/accounts', {
        method: 'POST',
        json: { address: input.address, access_token: input.access_token },
      }),
    onSuccess: () => {
      setDevAddress('')
      void client.invalidateQueries({ queryKey: ['email'] })
    },
  })

  const syncOne = useMutation({
    mutationFn: (accountId: string) => email(`/accounts/${accountId}/sync`, { method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['email'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })

  const updateSettings = useMutation({
    mutationFn: (input: {
      accountId: string
      patch: {
        sync_enabled?: boolean
        preferred_sync_hour_utc?: number
        lookback_days?: number
        notify_on_updates?: boolean
      }
    }) =>
      email(`/accounts/${input.accountId}/settings`, {
        method: 'PATCH',
        json: input.patch,
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['email'] }),
  })

  const disconnect = useMutation({
    mutationFn: (accountId: string) => email(`/accounts/${accountId}`, { method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['email'] }),
  })

  const handleGmailConnect = async () => {
    setGmailHint(null)
    try {
      const res = await connectGmail.mutateAsync()
      if (!res.configured) {
        setGmailHint(
          'Gmail OAuth is not configured yet on the local server. Add BT__MODULES__EMAIL__GMAIL_CLIENT_ID and BT__MODULES__EMAIL__GMAIL_CLIENT_SECRET to server/.env (see docs/backend/EMAIL_SETUP.md) and restart the server.',
        )
      } else if (res.launched) {
        setAwaitingGmail(true)
        const uri = res.redirectUri?.trim()
        setGmailHint(
          uri
            ? `Opened Google sign-in. If Google shows redirect_uri_mismatch, add this exact URI under Authorised redirect URIs and Save: ${uri}`
            : 'Opened Google sign-in in a new tab. Complete consent — this page will show Connected when it finishes.',
        )
      }
    } catch (err) {
      setGmailHint(err instanceof Error ? err.message : 'Failed to start Gmail OAuth')
    }
  }

  const syncStatus = statusQuery.data
  const accounts = syncStatus?.accounts ?? []
  const logs = syncStatus?.recent_logs ?? []
  const gmailAccounts = accounts.filter((acc) => acc.provider === 'gmail')
  const gmailConnected = gmailAccounts.length > 0

  useEffect(() => {
    if (!gmailConnected) return
    setAwaitingGmail(false)
    setGmailHint(null)
  }, [gmailConnected])

  useEffect(() => {
    if (!awaitingGmail || gmailConnected) return
    const tick = window.setInterval(() => {
      void client.invalidateQueries({ queryKey: ['email'] })
    }, 2000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void client.invalidateQueries({ queryKey: ['email'] })
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [awaitingGmail, gmailConnected, client])

  return (
    <section className="space-y-4 rounded-lg border border-border/60 bg-card/40 p-3.5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <MailIcon className="size-4 text-primary" />
            Email Intelligence & Daily Sync
          </h3>
          <p className="mt-0.5 text-muted-foreground">
            Automatically detects confirmations, assessments, interview invites, offers, and rejections with least-privilege{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">gmail.readonly</code> access.
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            Your One Panel sign-in (Settings → Integrations → Account) is only how you log into the backend. The mailbox
            listed below is whichever Google account you pick on Google&apos;s consent screen—it does not have to match
            your app login. While the OAuth app is in Google <strong>Testing</strong> mode, that Google account must be
            added under Test users in Google Cloud.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {accounts.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={syncAll.isPending}
              onClick={() => void syncAll.mutateAsync()}
            >
              {syncAll.isPending ? (
                <Loader2Icon className="mr-1.5 size-3 animate-spin" />
              ) : (
                <RefreshCwIcon className="mr-1.5 size-3" />
              )}
              Sync all now
            </Button>
          ) : null}
          {gmailConnected ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              disabled={connectGmail.isPending}
              onClick={() => void handleGmailConnect()}
            >
              {connectGmail.isPending ? (
                <Loader2Icon className="mr-1.5 size-3 animate-spin" />
              ) : (
                <ShieldCheckIcon className="mr-1.5 size-3" />
              )}
              Connect another Gmail
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              disabled={connectGmail.isPending}
              onClick={() => void handleGmailConnect()}
            >
              {connectGmail.isPending ? (
                <Loader2Icon className="mr-1.5 size-3 animate-spin" />
              ) : (
                <ShieldCheckIcon className="mr-1.5 size-3" />
              )}
              Connect Gmail (OAuth)
            </Button>
          )}
        </div>
      </div>

      {gmailConnected ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-foreground">
          <CheckCircle2Icon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            <strong>Connected</strong>
            {' · '}
            {gmailAccounts.map((acc) => acc.address).join(', ')}
            . Tokens stay on the local backend until you disconnect. Use Sync to fetch mail — you do not need to
            connect again.
          </span>
        </div>
      ) : null}

      {gmailHint && !gmailConnected ? (
        <div className="rounded-md border border-blue-500/30 bg-blue-500/10 p-2.5 text-xs text-foreground">
          {gmailHint}
        </div>
      ) : null}

      {statusQuery.isError ? (
        <p className="flex items-center gap-1.5 text-destructive">
          <AlertCircleIcon className="size-3.5" />
          Enable the email module on your backend to connect mailboxes.
        </p>
      ) : null}

      {/* Connected Mailboxes */}
      {accounts.length > 0 ? (
        <ul className="space-y-2.5">
          {accounts.map((acc) => (
            <li
              key={acc.id}
              className="space-y-2.5 rounded-lg border border-border/60 bg-background/80 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate font-semibold text-foreground">{acc.address}</span>
                  <Badge variant="secondary" className="text-xs uppercase">
                    {acc.provider}
                  </Badge>
                  {acc.provider === 'gmail' && !acc.last_error ? (
                    <Badge className="bg-emerald-600/15 text-emerald-700 text-xs dark:text-emerald-400">
                      Connected
                    </Badge>
                  ) : null}
                  {acc.last_error ? (
                    <Badge variant="destructive" className="text-xs">
                      Sync error
                    </Badge>
                  ) : acc.last_sync_at ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2Icon className="size-3" />
                      Synced {new Date(acc.last_sync_at).toLocaleString()}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2 text-xs"
                    disabled={syncOne.isPending}
                    onClick={() => void syncOne.mutateAsync(acc.id)}
                  >
                    {syncOne.isPending ? (
                      <Loader2Icon className="mr-1 size-3 animate-spin" />
                    ) : (
                      <RefreshCwIcon className="mr-1 size-3" />
                    )}
                    Sync
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-destructive hover:bg-destructive/10"
                    disabled={disconnect.isPending}
                    onClick={() => void disconnect.mutateAsync(acc.id)}
                    aria-label="Disconnect mailbox"
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </div>
              </div>

              {acc.last_error ? (
                <div className="space-y-1 rounded bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
                  <p>{acc.last_error}</p>
                  {/token refresh|invalid_grant/i.test(acc.last_error) ? (
                    <p className="text-[11px] leading-relaxed text-destructive/90">
                      Google Testing-mode refresh tokens can expire (~7 days) or be revoked. Disconnect this
                      mailbox, click Connect Gmail again, and complete consent while{' '}
                      <strong>{acc.address}</strong> is listed under Test users in Google Cloud.
                    </p>
                  ) : /Gmail API error 403/i.test(acc.last_error) ? (
                    <p className="text-[11px] leading-relaxed text-destructive/90">
                      Confirm Gmail API is enabled for your Google Cloud project and the account still has{' '}
                      <code className="rounded bg-destructive/10 px-0.5">gmail.readonly</code> access.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Per-account Schedule & Lookback Controls */}
              <div className="grid gap-2.5 border-t border-border/40 pt-2 sm:grid-cols-3">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Daily auto-sync</span>
                  <Switch
                    checked={acc.sync_enabled}
                    onCheckedChange={(checked) =>
                      void updateSettings.mutateAsync({
                        accountId: acc.id,
                        patch: { sync_enabled: checked },
                      })
                    }
                  />
                </label>

                <label className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Sync hour (UTC)</span>
                  <select
                    value={acc.preferred_sync_hour_utc}
                    onChange={(e) =>
                      void updateSettings.mutateAsync({
                        accountId: acc.id,
                        patch: { preferred_sync_hour_utc: Number(e.target.value) },
                      })
                    }
                    className="h-6 rounded border bg-background px-1.5 text-xs"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00 UTC
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Lookback window</span>
                  <select
                    value={acc.lookback_days}
                    onChange={(e) =>
                      void updateSettings.mutateAsync({
                        accountId: acc.id,
                        patch: { lookback_days: Number(e.target.value) },
                      })
                    }
                    className="h-6 rounded border bg-background px-1.5 text-xs"
                  >
                    <option value={7}>7 days</option>
                    <option value={14}>14 days</option>
                    <option value={30}>30 days</option>
                    <option value={60}>60 days</option>
                  </select>
                </label>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-md border border-dashed p-3 text-center text-muted-foreground">
          No mailbox connected yet. Connect Gmail for automated read-only daily sync.
        </p>
      )}

      {/* Recent Sync Execution Logs */}
      {logs.length > 0 ? (
        <div className="space-y-1.5 border-t border-border/50 pt-2.5">
          <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <ClockIcon className="size-3" />
            Recent Sync Runs
          </p>
          <div className="max-h-36 space-y-1 overflow-y-auto">
            {logs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/40 px-2 py-1 text-xs"
              >
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant={log.status === 'failed' ? 'destructive' : 'secondary'}
                    className="h-4 px-1 text-xs capitalize"
                  >
                    {log.status}
                  </Badge>
                  <span className="text-muted-foreground">
                    {log.messages_fetched} fetched · {log.job_emails_found} job emails ·{' '}
                    {log.applications_updated} updated
                    {log.review_items_created + log.conflicts_found > 0
                      ? ` · ${log.review_items_created + log.conflicts_found} to review`
                      : ''}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(log.started_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Collapsible Dev IMAP Stub Connector */}
      <div className="border-t border-border/40 pt-2">
        <button
          type="button"
          className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          onClick={() => setShowDevForm((v) => !v)}
        >
          {showDevForm ? 'Hide dev stub mailbox' : 'Add local dev / IMAP stub mailbox'}
        </button>
        {showDevForm ? (
          <form
            className="mt-2 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const addr = devAddress.trim()
              if (!addr) return
              void connectStub.mutate({ address: addr, access_token: 'dev-stub-token' })
            }}
          >
            <div className="flex-1">
              <Label htmlFor="dev-email-address" className="text-xs">
                Mailbox address (dev stub)
              </Label>
              <Input
                id="dev-email-address"
                type="email"
                value={devAddress}
                onChange={(e) => setDevAddress(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 h-8 text-xs"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              className="h-8 text-xs"
              disabled={connectStub.isPending || !devAddress.trim()}
            >
              Add stub
            </Button>
          </form>
        ) : null}
      </div>
    </section>
  )
}
