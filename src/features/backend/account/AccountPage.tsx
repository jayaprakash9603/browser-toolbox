import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  KeyRoundIcon,
  LoaderCircleIcon,
  PlugIcon,
  TriangleAlertIcon,
  UserRoundIcon,
} from 'lucide-react'

import { Link, useRouter } from '@/app/router'
import { SettingsGroup, SettingsRow } from '@/app/pages/settings/ui'
import { formatBackendError } from '@/core/backend/problem'
import {
  accountSnapshotFromMe,
  changeAccountPassword,
  patchAccountMe,
  useAccountMe,
} from '@/features/backend/account/api'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthPasswordField } from '@/features/backend/auth/AuthPasswordField'
import { AccountAvatar } from '@/features/backend/components/AccountAvatar'
import { BackendConnectionIndicator } from '@/features/backend/components/BackendConnectionIndicator'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { BackButton } from '@/shared/components/BackButton'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

function formatWhen(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function AccountPage() {
  const { t } = useTranslation()
  const { state, request } = useBackend()
  const { account, logout, syncAccount, isAuthenticated } = useAuth()
  const { navigate } = useRouter()
  const connection = state.connection
  const me = useAccountMe(isAuthenticated)

  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [nameBusy, setNameBusy] = useState(false)
  const [nameSaved, setNameSaved] = useState(false)
  const [nameError, setNameError] = useState<ReturnType<typeof formatBackendError> | null>(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [passwordError, setPasswordError] = useState<ReturnType<typeof formatBackendError> | null>(
    null,
  )

  const snapshot = account
  const displayName = nameDraft ?? me.data?.display_name ?? snapshot?.displayName ?? ''

  const syncedKey = useRef<string | null>(null)
  useEffect(() => {
    if (!me.data) return
    const next = accountSnapshotFromMe(me.data)
    const key = `${next.id}:${next.email}:${next.displayName ?? ''}:${next.verified}:${next.roles.join(',')}`
    if (syncedKey.current === key) return
    if (
      account &&
      next.displayName === account.displayName &&
      next.verified === account.verified &&
      next.email === account.email &&
      next.roles.join('\0') === account.roles.join('\0')
    ) {
      syncedKey.current = key
      return
    }
    syncedKey.current = key
    void syncAccount(next)
  }, [account, me.data, syncAccount])
  const needsSetup = !state.settings.baseUrl || connection === 'unconfigured'
  const unreachable = connection === 'degraded' || connection === 'connecting'
  const needsSignIn = connection === 'connected_unauthenticated'

  const saveName = async (event: FormEvent) => {
    event.preventDefault()
    setNameBusy(true)
    setNameError(null)
    setNameSaved(false)
    try {
      const next = await patchAccountMe(request, displayName.trim() || null)
      await syncAccount(accountSnapshotFromMe(next))
      setNameDraft(null)
      setNameSaved(true)
    } catch (caught) {
      setNameError(formatBackendError(caught))
    } finally {
      setNameBusy(false)
    }
  }

  const savePassword = async (event: FormEvent) => {
    event.preventDefault()
    setPasswordError(null)
    setPasswordSaved(false)
    if (newPassword !== confirmPassword) {
      setPasswordError({
        title: t('account.passwordMismatch'),
        detail: t('account.passwordMismatch'),
        code: null,
        field: 'password',
      })
      return
    }
    setPasswordBusy(true)
    try {
      await changeAccountPassword(request, { currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordSaved(true)
    } catch (caught) {
      setPasswordError(formatBackendError(caught))
    } finally {
      setPasswordBusy(false)
    }
  }

  const signOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <div className="@container h-full overflow-x-clip overflow-y-auto">
      <div className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="flex items-center gap-2 px-4 py-3">
          <BackButton />
          <div className="min-w-0">
            <h1 className="text-base leading-tight font-semibold">{t('account.title')}</h1>
            <p className="truncate text-xs text-muted-foreground">{t('account.description')}</p>
          </div>
        </div>
      </div>

      <div className="mx-auto flex max-w-xl flex-col gap-6 p-4 pb-8">
        {needsSetup ? (
          <EmptyGate
            title={t('account.connectTitle')}
            body={t('account.connectBody')}
            action={
              <Button asChild>
                <Link to="/settings#integrations">{t('account.connectCta')}</Link>
              </Button>
            }
          />
        ) : unreachable ? (
          <EmptyGate
            title={t('account.retryTitle')}
            body={t('account.retryBody')}
            extra={<BackendConnectionIndicator />}
          />
        ) : needsSignIn || !snapshot ? (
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
        ) : me.isLoading ? (
          <AppLoadingSkeleton variant="settings" label={t('nav.loading')} />
        ) : (
          <>
            {me.error ? (
              <AuthErrorAlert problem={formatBackendError(me.error)} />
            ) : null}

            {me.data?.must_change_password ? (
              <div
                role="status"
                className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3"
              >
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
                <p className="text-sm text-foreground">{t('account.mustChangePassword')}</p>
              </div>
            ) : null}

            <section className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-4 py-6 text-center shadow-xs">
              <AccountAvatar account={snapshot} size="lg" showUnverified />
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold">
                  {snapshot.displayName?.trim() || snapshot.email}
                </h2>
                <p className="truncate text-sm text-muted-foreground">{snapshot.email}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {snapshot.verified ? t('account.verified') : t('account.unverified')}
                </span>
                {(me.data?.roles ?? snapshot.roles).map((role) => (
                  <span
                    key={role}
                    className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
                  >
                    {role}
                  </span>
                ))}
              </div>
            </section>

            <SettingsGroup
              id="profile"
              icon={UserRoundIcon}
              title={t('account.identity')}
              description={t('account.identityDescription')}
            >
              <form onSubmit={(event) => void saveName(event)}>
                <SettingsRow stacked label={t('account.displayName')}>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="account-display-name"
                      autoComplete="name"
                      value={displayName}
                      onChange={(event) => {
                        setNameDraft(event.target.value)
                        setNameSaved(false)
                      }}
                      maxLength={120}
                    />
                    <Button type="submit" size="sm" disabled={nameBusy} className="shrink-0">
                      {nameBusy ? t('account.saving') : t('account.saveName')}
                    </Button>
                  </div>
                  {nameSaved ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">{t('account.saved')}</p>
                  ) : null}
                  {nameError ? <AuthErrorAlert problem={nameError} /> : null}
                </SettingsRow>
              </form>
              <SettingsRow label={t('account.email')}>
                <span className="max-w-[14rem] truncate text-sm text-muted-foreground">{snapshot.email}</span>
              </SettingsRow>
              {formatWhen(me.data?.created_at ?? null) ? (
                <SettingsRow label={t('account.created')}>
                  <span className="text-sm text-muted-foreground">
                    {formatWhen(me.data?.created_at ?? null)}
                  </span>
                </SettingsRow>
              ) : null}
              {formatWhen(me.data?.last_login_at ?? null) ? (
                <SettingsRow label={t('account.lastLogin')}>
                  <span className="text-sm text-muted-foreground">
                    {formatWhen(me.data?.last_login_at ?? null)}
                  </span>
                </SettingsRow>
              ) : null}
            </SettingsGroup>

            <SettingsGroup
              id="password"
              icon={KeyRoundIcon}
              title={t('account.password')}
              description={t('account.passwordDescription')}
            >
              <form onSubmit={(event) => void savePassword(event)} className="flex flex-col gap-1">
                <div className="px-4 py-3.5">
                  <AuthPasswordField
                    id="account-current-password"
                    label={t('account.currentPassword')}
                    value={currentPassword}
                    onChange={(value) => {
                      setCurrentPassword(value)
                      setPasswordSaved(false)
                    }}
                    autoComplete="current-password"
                    required
                    invalid={passwordError?.field === 'password'}
                    describedBy={passwordError ? 'account-password-error' : undefined}
                  />
                </div>
                <div className="px-4 py-3.5">
                  <AuthPasswordField
                    id="account-new-password"
                    label={t('account.newPassword')}
                    value={newPassword}
                    onChange={(value) => {
                      setNewPassword(value)
                      setPasswordSaved(false)
                    }}
                    autoComplete="new-password"
                    required
                    invalid={passwordError?.field === 'password'}
                    describedBy={passwordError ? 'account-password-error' : 'account-password-hint'}
                    hint={
                      <p id="account-password-hint" className="text-xs leading-relaxed text-muted-foreground">
                        {t('account.passwordHint')}
                      </p>
                    }
                  />
                </div>
                <div className="px-4 py-3.5">
                  <AuthPasswordField
                    id="account-confirm-password"
                    label={t('account.confirmPassword')}
                    value={confirmPassword}
                    onChange={(value) => {
                      setConfirmPassword(value)
                      setPasswordSaved(false)
                    }}
                    autoComplete="new-password"
                    required
                    invalid={passwordError?.field === 'password'}
                  />
                </div>
                <div className="flex flex-col gap-3 px-4 py-3.5">
                  {passwordError ? (
                    <div id="account-password-error">
                      <AuthErrorAlert problem={passwordError} />
                    </div>
                  ) : null}
                  {passwordSaved ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      {t('account.passwordChanged')}
                    </p>
                  ) : null}
                  <Button type="submit" disabled={passwordBusy} className="h-10 w-full sm:w-auto">
                    {passwordBusy ? (
                      <>
                        <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                        {t('account.changingPassword')}
                      </>
                    ) : (
                      t('account.changePassword')
                    )}
                  </Button>
                </div>
              </form>
            </SettingsGroup>

            <SettingsGroup id="session" icon={PlugIcon} title={t('account.session')} tone="danger">
              <SettingsRow
                stacked
                label={t('account.signOut')}
                description={t('account.signOutDescription')}
              >
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>
                    {t('account.signOut')}
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/settings#integrations">{t('account.integrations')}</Link>
                  </Button>
                </div>
              </SettingsRow>
            </SettingsGroup>
          </>
        )}
      </div>
    </div>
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
