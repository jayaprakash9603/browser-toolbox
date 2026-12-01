import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { UserRoundIcon } from 'lucide-react'

import { Link } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import {
  accountSnapshotFromMe,
  useAccountMe,
} from '@/features/backend/account/api'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { BackendConnectionIndicator } from '@/features/backend/components/BackendConnectionIndicator'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'

export function WorkspaceGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { state } = useBackend()
  const { account, syncAccount, isAuthenticated } = useAuth()
  const connection = state.connection
  const me = useAccountMe(isAuthenticated)

  const syncedKey = useRef<string | null>(null)
  useEffect(() => {
    if (!me.data) return
    const next = accountSnapshotFromMe(me.data)
    const key = `${next.id}:${next.email}:${next.displayName ?? ''}:${next.verified}:${next.roles.join(',')}:${next.avatarUrl ?? ''}:${next.avatarUploaded}`
    if (syncedKey.current === key) return
    syncedKey.current = key
    if (
      account &&
      next.displayName === account.displayName &&
      next.verified === account.verified &&
      next.email === account.email &&
      next.roles.join('\0') === account.roles.join('\0') &&
      next.avatarUrl === account.avatarUrl &&
      next.avatarUploaded === account.avatarUploaded
    ) {
      return
    }
    void syncAccount(next)
  }, [account, me.data, syncAccount])

  const needsSetup = !state.settings.baseUrl || connection === 'unconfigured'
  const unreachable = connection === 'degraded' || connection === 'connecting'
  const needsSignIn = connection === 'connected_unauthenticated' || !account

  if (needsSetup) {
    return (
      <EmptyGate
        title={t('account.connectTitle')}
        body={t('account.connectBody')}
        action={
          <Button asChild>
            <Link to="/settings#integrations">{t('account.connectCta')}</Link>
          </Button>
        }
      />
    )
  }
  if (unreachable) {
    return (
      <EmptyGate
        title={t('account.retryTitle')}
        body={t('account.retryBody')}
        extra={<BackendConnectionIndicator />}
      />
    )
  }
  if (needsSignIn) {
    return (
      <EmptyGate
        title={t('account.signInTitle')}
        body={t('account.signInBody')}
        extra={<BackendConnectionIndicator />}
        action={
          <Button asChild>
            <Link to="/auth/login">{t('account.signInCta')}</Link>
          </Button>
        }
      />
    )
  }
  if (me.isLoading) return <AppLoadingSkeleton variant="settings" label={t('nav.loading')} />
  return (
    <>
      {me.error ? <AuthErrorAlert problem={formatBackendError(me.error)} /> : null}
      {children}
    </>
  )
}

function EmptyGate({
  title,
  body,
  action,
  extra,
}: {
  title: string
  body: string
  action?: ReactNode
  extra?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed bg-muted/20 px-6 py-10 text-center">
      <UserRoundIcon className="size-8 text-muted-foreground" aria-hidden />
      <div className="space-y-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
      </div>
      {extra ? <div className="w-full max-w-sm text-left">{extra}</div> : null}
      {action}
    </div>
  )
}
