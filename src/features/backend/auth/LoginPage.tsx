import { LoaderCircleIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Link, useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { AuthPasswordField } from '@/features/backend/auth/AuthPasswordField'
import { clearAuthEmail, peekAuthEmail } from '@/features/backend/auth/emailHandoff'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Checkbox } from '@/shared/components/ui/checkbox'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { GoogleSignInButton } from '@/features/backend/auth/GoogleSignInButton'

export function LoginPage() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const { state } = useBackend()
  const { navigate } = useRouter()
  const backendReady =
    Boolean(state.settings.baseUrl) &&
    state.connection !== 'unconfigured' &&
    state.connection !== 'degraded'
  const [email, setEmail] = useState(() => peekAuthEmail())
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (!backendReady) {
        throw new Error(t('auth.backendNotReady'))
      }
      await login(email, password, remember)
      clearAuthEmail()
      navigate('/')
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  const invalidPassword = error?.field === 'password'
  const invalidEmail = error?.field === 'email'
  const errorId = error ? 'signin-error' : undefined

  return (
    <AuthFormShell title={t('auth.signInTitle')} subtitle={t('auth.signInSubtitle')}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="backend-email">{t('auth.email')}</Label>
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
            aria-describedby={invalidEmail ? errorId : undefined}
          />
        </div>
        <AuthPasswordField
          id="backend-password"
          label={t('auth.password')}
          value={password}
          onChange={(value) => {
            setPassword(value)
            if (error) setError(null)
          }}
          autoComplete="current-password"
          required
          invalid={invalidPassword}
          describedBy={errorId}
        />
        <div className="flex items-center gap-2">
          <Checkbox
            id="backend-remember"
            checked={remember}
            onCheckedChange={(value) => setRemember(value !== false)}
          />
          <Label htmlFor="backend-remember" className="font-normal text-muted-foreground">
            {t('auth.keepSignedIn')}
          </Label>
        </div>
        {error ? (
          <div id="signin-error">
            <AuthErrorAlert problem={error} />
          </div>
        ) : null}
        <Button type="submit" disabled={busy || !backendReady} className="h-10">
          {busy ? (
            <>
              <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
              {t('auth.signingIn')}
            </>
          ) : (
            t('auth.submitSignIn')
          )}
        </Button>
        {!backendReady ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{t('auth.backendNotReady')}</p>
        ) : null}
        <GoogleSignInButton remember={remember} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Link to="/auth/register" className="text-primary underline-offset-2 hover:underline">
            {t('auth.createAccount')}
          </Link>
          <span className="text-muted-foreground" aria-hidden>
            ·
          </span>
          <Link to="/auth/forgot" className="text-primary underline-offset-2 hover:underline">
            {t('auth.forgotPassword')}
          </Link>
        </div>
      </form>
    </AuthFormShell>
  )
}
