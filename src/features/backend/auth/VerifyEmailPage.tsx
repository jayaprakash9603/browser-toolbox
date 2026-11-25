import { useEffect, useMemo, useState } from 'react'

import { Link, useRouter } from '@/app/router'
import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { sendMessage } from '@/core/messaging'

export function VerifyEmailPage() {
  const { search } = useRouter()
  const token = useMemo(() => new URLSearchParams(search).get('token') ?? '', [search])
  const [message, setMessage] = useState('Verifying…')

  useEffect(() => {
    if (!token) {
      setMessage('Verification token is missing.')
      return
    }
    void sendMessage({ type: 'BACKEND_VERIFY_EMAIL', token })
      .then(() => setMessage('Email verified. You can sign in now.'))
      .catch(() => setMessage('Verification failed or the link expired.'))
  }, [token])

  return (
    <AuthFormShell title="Verify email">
      <p className="text-sm text-muted-foreground">{message}</p>
      <p className="text-xs">
        <Link to="/auth/login" className="text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthFormShell>
  )
}