import { useState } from 'react'

import { Link, useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'

export function RegisterPage() {
  const { register } = useAuth()
  const { state } = useBackend()
  const { navigate } = useRouter()
  const backendReady =
    state.settings.baseUrl &&
    state.connection !== 'unconfigured' &&
    state.connection !== 'degraded'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (!backendReady) {
        throw new Error(
          'Connect your backend first (Settings → Integrations → Save & connect), then register.',
        )
      }
      await register(email, password, displayName || undefined)
      navigate('/auth/login')
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthFormShell title="Create account">
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="register-email">Email</Label>
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              if (error) setError(null)
            }}
            required
            aria-invalid={error?.field === 'email' || undefined}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="register-name">Display name</Label>
          <Input
            id="register-name"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="register-password">Password</Label>
          <Input
            id="register-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error) setError(null)
            }}
            required
            aria-invalid={error?.field === 'password' || undefined}
          />
          <p className="text-xs leading-relaxed text-muted-foreground">Use at least 10 characters.</p>
        </div>
        {error ? <AuthErrorAlert problem={error} /> : null}
        <Button type="submit" disabled={busy || !backendReady} className="h-10">
          {busy ? 'Creating…' : 'Create account'}
        </Button>
        <p className="text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/auth/login" className="text-primary underline-offset-2 hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthFormShell>
  )
}