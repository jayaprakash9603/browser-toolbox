import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LoaderCircleIcon } from 'lucide-react'

import {
  WorkspaceCard,
  WorkspaceCardHeader,
  WorkspaceCardRow,
  WorkspacePageHeader,
} from '@/app/pages/account-workspace/WorkspaceCard'
import { formatBackendError } from '@/core/backend/problem'
import {
  changeAccountPassword,
  revokeAuthSession,
  revokeOtherAuthSessions,
  useAuthSessions,
} from '@/features/backend/account/api'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthPasswordField } from '@/features/backend/auth/AuthPasswordField'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'

function formatWhen(iso: string | null): string {
  const date = new Date(iso ?? '')
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function SecurityPrivacyPage() {
  const { t } = useTranslation()
  const { request } = useBackend()
  const { isAuthenticated } = useAuth()
  const sessions = useAuthSessions(isAuthenticated)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [passwordError, setPasswordError] = useState<ReturnType<typeof formatBackendError> | null>(null)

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

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.security.title')}
        description={t('workspace.security.description')}
      />
      <WorkspaceCard>
        <WorkspaceCardHeader
          title={t('account.password')}
          description={t('account.passwordDescription')}
        />
        <form onSubmit={(event) => void savePassword(event)} className="flex flex-col gap-4 border-t px-5 py-5">
          <AuthPasswordField
            id="security-current-password"
            label={t('account.currentPassword')}
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
            required
          />
          <AuthPasswordField
            id="security-new-password"
            label={t('account.newPassword')}
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
            required
            hint={
              <p className="text-xs text-muted-foreground">{t('account.passwordHint')}</p>
            }
          />
          <AuthPasswordField
            id="security-confirm-password"
            label={t('account.confirmPassword')}
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            required
          />
          {passwordError ? <AuthErrorAlert problem={passwordError} /> : null}
          {passwordSaved ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-300">{t('account.passwordChanged')}</p>
          ) : null}
          <Button type="submit" disabled={passwordBusy} className="w-full sm:w-auto">
            {passwordBusy ? (
              <>
                <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                {t('account.changingPassword')}
              </>
            ) : (
              t('account.changePassword')
            )}
          </Button>
        </form>
      </WorkspaceCard>

      <WorkspaceCard>
        <WorkspaceCardRow
          title={t('workspace.security.twoFactor')}
          description={t('workspace.security.twoFactorHint')}
          action={
            <Button type="button" variant="outline" size="sm" disabled>
              {t('workspace.security.twoFactorUnavailable')}
            </Button>
          }
        />
      </WorkspaceCard>

      <WorkspaceCard>
        <WorkspaceCardHeader
          title={t('workspace.security.sessions')}
          description={t('workspace.security.sessionsHint')}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void revokeOtherAuthSessions(request).then(() => sessions.refetch())
              }}
            >
              {t('workspace.security.signOutOthers')}
            </Button>
          }
        />
        <ul>
          {(sessions.data ?? []).map((session) => (
            <li key={session.id} className="flex flex-col gap-2 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">
                  {session.user_agent || t('workspace.security.unknownDevice')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('workspace.security.lastActive', { when: formatWhen(session.last_seen_at) })}
                </p>
              </div>
              {session.current ? (
                <Badge variant="secondary">{t('workspace.security.thisDevice')}</Badge>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void revokeAuthSession(request, session.id).then(() => sessions.refetch())
                  }}
                >
                  {t('workspace.security.revoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </WorkspaceCard>
    </div>
  )
}
