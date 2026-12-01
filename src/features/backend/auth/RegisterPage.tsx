import { LoaderCircleIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { Link, useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { AuthPasswordField } from '@/features/backend/auth/AuthPasswordField'
import { stashAuthEmail } from '@/features/backend/auth/emailHandoff'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { GoogleSignInButton } from '@/features/backend/auth/GoogleSignInButton'

export function RegisterPage() {
  const { t } = useTranslation()
  const { register } = useAuth()
  const { state } = useBackend()
  const { navigate } = useRouter()
  const backendReady =
    Boolean(state.settings.baseUrl) &&
    state.connection !== 'unconfigured' &&
    state.connection !== 'degraded'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (!backendReady) {
        throw new Error(t('auth.backendNotReadyRegister'))
      }
      await register(email, password, displayName || undefined)
      stashAuthEmail(email)
      navigate('/auth/login')
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  const errorId = error ? 'register-error' : undefined

  return (
    <AuthFormShell title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="register-email">{t('auth.email')}</Label>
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
            aria-describedby={error?.field === 'email' ? errorId : undefined}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="register-name">
            {t('auth.displayName')}
            <span className="font-normal text-muted-foreground"> ({t('auth.displayNameOptional')})</span>
          </Label>
          <Input
            id="register-name"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            maxLength={120}
          />
        </div>
        <AuthPasswordField
          id="register-password"
          label={t('auth.password')}
          value={password}
          onChange={(value) => {
            setPassword(value)
            if (error) setError(null)
          }}
          autoComplete="new-password"
          required
          invalid={error?.field === 'password'}
          describedBy={error?.field === 'password' ? errorId : 'register-password-hint'}
          hint={
            <p id="register-password-hint" className="text-xs leading-relaxed text-muted-foreground">
              {t('auth.passwordHint')}
            </p>
          }
        />
        {error ? (
          <div id="register-error">
            <AuthErrorAlert problem={error} />
          </div>
        ) : null}
        <Button type="submit" disabled={busy || !backendReady} className="h-10">
          {busy ? (
            <>
              <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
              {t('auth.creating')}
            </>
          ) : (
            t('auth.submitRegister')
          )}
        </Button>
        {!backendReady ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{t('auth.backendNotReadyRegister')}</p>
        ) : null}
        <GoogleSignInButton />
        <p className="text-sm text-muted-foreground">
          {t('auth.alreadyHaveAccount')}{' '}
          <Link to="/auth/login" className="text-primary underline-offset-2 hover:underline">
            {t('auth.submitSignIn')}
          </Link>
        </p>
      </form>
    </AuthFormShell>
  )
}
