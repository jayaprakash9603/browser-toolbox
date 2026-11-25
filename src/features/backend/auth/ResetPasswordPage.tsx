import { useMemo, useState } from 'react'

import { useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { sendMessageRequired } from '@/core/messaging/requireMessage'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'

export function ResetPasswordPage() {
  const { search, navigate } = useRouter()
  const token = useMemo(() => new URLSearchParams(search).get('token') ?? '', [search])
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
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
    <AuthFormShell title="Reset password">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="reset-password">New password</Label>
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            aria-invalid={error?.field === 'password' || undefined}
          />
        </div>
        {error ? <AuthErrorAlert problem={error} /> : null}
        <Button type="submit" disabled={busy} className="h-10">
          {busy ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </AuthFormShell>
  )
}