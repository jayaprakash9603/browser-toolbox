import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Link, useRouter } from '@/app/router'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { sendMessage } from '@/core/messaging'

export function VerifyEmailPage() {
  const { t } = useTranslation()
  const { search } = useRouter()
  const token = useMemo(() => new URLSearchParams(search).get('token') ?? '', [search])
  const [result, setResult] = useState<{ token: string; message: string } | null>(null)

  useEffect(() => {
    if (!token) return
    void sendMessage({ type: 'BACKEND_VERIFY_EMAIL', token })
      .then(() => setResult({ token, message: 'Email verified. You can sign in now.' }))
      .catch(() => setResult({ token, message: 'Verification failed or the link expired.' }))
  }, [token])

  const message =
    !token
      ? 'Verification token is missing.'
      : result?.token === token
        ? result.message
        : 'Verifying…'

  return (
    <AuthFormShell title={t('auth.verifyTitle')}>
      <p className="text-sm text-muted-foreground">{message}</p>
      <p className="text-xs">
        <Link to="/auth/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthFormShell>
  )
}