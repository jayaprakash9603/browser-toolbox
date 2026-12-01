import { LoaderCircleIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'

import { useRouter } from '@/app/router'
import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'

export function GoogleSignInButton({ remember = true }: { remember?: boolean }) {
  const { t } = useTranslation()
  const { request } = useBackend()
  const { loginWithGoogle } = useAuth()
  const { navigate } = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)
  const config = useQuery({
    queryKey: ['backend', 'auth', 'config'],
    queryFn: async () => {
      const result = await request({ path: '/api/v1/auth/config' })
      if (!result) return { methods: [] as string[] }
      return JSON.parse(result.body) as { methods?: string[] }
    },
  })

  if (!config.data?.methods?.includes('google')) return error ? <AuthErrorAlert problem={error} /> : null

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">{t('auth.or')}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      {error ? <AuthErrorAlert problem={error} /> : null}
      <Button
        type="button"
        variant="outline"
        className="h-10"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setError(null)
          void loginWithGoogle(remember)
            .then(() => navigate('/'))
            .catch((caught) => setError(formatBackendError(caught)))
            .finally(() => setBusy(false))
        }}
      >
        {busy ? <LoaderCircleIcon className="size-4 animate-spin" aria-hidden /> : null}
        {t('auth.continueWithGoogle')}
      </Button>
    </div>
  )
}
