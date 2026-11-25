import { useState } from 'react'

import { Link, useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'

export function LoginPage() {
  const { login } = useAuth()
  const { state } = useBackend()
  const { navigate } = useRouter()
  const backendReady =
    state.settings.baseUrl &&
    state.connection !== 'unconfigured' &&
    state.connection !== 'degraded'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (!backendReady) {
        throw new Error(
          'Connect your backend first (Settings → Integrations → Save & connect), then sign in.',
        )
      }
      await login(email, password)
      navigate('/')
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  const invalidPassword = error?.field === 'password'
  const invalidEmail = error?.field === 'email'

  return (
    <AuthFormShell title="Sign in">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="backend-email">Email</Label>
          <Input
            id="backend-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              if (error) setError(null)
            }}
            required
            aria-invalid={invalidEmail || undefined}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="backend-password">Password</Label>
          <Input
            id="backend-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error) setError(null)
            }}
            required
            aria-invalid={invalidPassword || undefined}
            aria-describedby={error ? 'signin-error' : undefined}
          />
        </div>
        {error ? (
          <div id="signin-error">
            <AuthErrorAlert problem={error} />
          </div>
        ) : null}
        <Button type="submit" disabled={busy || !backendReady} className="h-10">
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <p className="text-sm text-muted-foreground">
          <Link to="/auth/register" className="text-primary underline-offset-2 hover:underline">
            Create an account
          </Link>
          {' · '}
          <Link to="/auth/forgot" className="text-primary underline-offset-2 hover:underline">
            Forgot password
          </Link>
        </p>
      </form>
    </AuthFormShell>
  )
}