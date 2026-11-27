import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await sendMessageRequired({ type: 'BACKEND_FORGOT_PASSWORD', email })
      setDone(true)
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFormShell title={t('auth.forgotTitle')}>
      {done ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          If an account exists for that email, reset instructions were sent.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="forgot-email">Email</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          {error ? <AuthErrorAlert problem={error} /> : null}
          <Button type="submit" disabled={busy} className="h-10">
            {busy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </AuthFormShell>
  )
}