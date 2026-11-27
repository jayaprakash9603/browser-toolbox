import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { AuthPasswordField } from '@/features/backend/auth/AuthPasswordField'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import { Button } from '@/shared/components/ui/button'

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const { search, navigate } = useRouter()
  const token = useMemo(() => new URLSearchParams(search).get('token') ?? '', [search])
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!token) {
      setError({
        title: 'Reset link is incomplete',
        detail: 'Open the full link from your email, then try again.',
        code: null,
        field: null,
      })
      return
    }
    setBusy(true)
    try {
      await sendMessageRequired({ type: 'BACKEND_RESET_PASSWORD', token, password })
      navigate('/auth/login')
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFormShell title={t('auth.resetTitle')} subtitle={t('auth.resetSubtitle')}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <AuthPasswordField
          id="reset-password"
          label={t('account.newPassword')}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          required
          invalid={error?.field === 'password'}
        />
        {error ? <AuthErrorAlert problem={error} /> : null}
        <Button type="submit" disabled={busy} className="h-10">
          {busy ? t('account.changingPassword') : t('auth.updatePassword')}
        </Button>
      </form>
    </AuthFormShell>
  )
}