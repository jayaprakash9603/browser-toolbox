import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { LoaderCircleIcon, LockIcon, UnlockIcon } from 'lucide-react'

import { formatBackendError } from '@/core/backend/problem'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AuthPasswordField } from '@/features/backend/auth/AuthPasswordField'
import { useBackendContext } from '@/features/backend/BackendContext'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'

type StepUpState = {
  unlocked: boolean
  expiresAt: number | null
  requestUnlock: () => void
  headers: () => Record<string, string>
}

const StepUpContext = createContext<StepUpState | null>(null)

export function useAdminStepUp(): StepUpState {
  const value = useContext(StepUpContext)
  if (!value) throw new Error('AdminStepUpProvider is required')
  return value
}

export function useAdminStepUpOptional(): StepUpState | null {
  return useContext(StepUpContext)
}

export function AdminStepUpProvider({ children }: { children: ReactNode }) {
  const { request } = useBackendContext()
  const [token, setToken] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const unlocked = Boolean(token && expiresAt && expiresAt > Date.now())

  const requestUnlock = useCallback(() => setDialogOpen(true), [])

  const headers = useCallback((): Record<string, string> => {
    if (!token || !expiresAt || expiresAt <= Date.now()) return {}
    return { 'X-Step-Up': token }
  }, [expiresAt, token])

  const value = useMemo(
    () => ({ unlocked, expiresAt, requestUnlock, headers }),
    [expiresAt, headers, requestUnlock, unlocked],
  )

  const submit = async (password: string) => {
    const result = await request({
      path: '/api/v1/auth/step-up',
      method: 'POST',
      json: { password },
    })
    if (!result) throw new Error('Backend is not connected.')
    if (result.status >= 400) {
      throw new Error(result.body || `Request failed (${result.status})`)
    }
    const body = JSON.parse(result.body) as { step_up_token: string; expires_at: string }
    setToken(body.step_up_token)
    setExpiresAt(new Date(body.expires_at).getTime())
    setDialogOpen(false)
  }

  return (
    <StepUpContext.Provider value={value}>
      {children}
      <StepUpDialog open={dialogOpen} onOpenChange={setDialogOpen} onSubmit={submit} />
    </StepUpContext.Provider>
  )
}

function StepUpDialog({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (password: string) => Promise<void>
}) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(password)
      setPassword('')
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          setPassword('')
          setError(null)
        }
      }}
    >
      <DialogContent>
        <form onSubmit={(event) => void submit(event)} className="contents">
          <DialogHeader>
            <DialogTitle>{t('admin.stepUp.title')}</DialogTitle>
            <DialogDescription>{t('admin.stepUp.body')}</DialogDescription>
          </DialogHeader>
          {error ? <AuthErrorAlert problem={error} /> : null}
          <AuthPasswordField
            id="admin-step-up-password"
            label={t('account.password')}
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            required
            invalid={error?.field === 'password'}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('admin.cancel')}
            </Button>
            <Button type="submit" disabled={busy || !password}>
              {busy ? <LoaderCircleIcon className="size-4 animate-spin" /> : null}
              {busy ? t('admin.stepUp.busy') : t('admin.stepUp.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AdminStepUpButton() {
  const { t } = useTranslation()
  const { unlocked, requestUnlock } = useAdminStepUp()
  return (
    <Button
      type="button"
      variant={unlocked ? 'outline' : 'secondary'}
      size="sm"
      className="gap-1.5"
      aria-label={unlocked ? t('admin.stepUp.unlocked') : t('admin.stepUp.locked')}
      onClick={requestUnlock}
    >
      {unlocked ? <UnlockIcon className="size-3.5" aria-hidden /> : <LockIcon className="size-3.5" aria-hidden />}
      <span className="hidden @[640px]:inline" aria-hidden>
        {unlocked ? t('admin.stepUp.unlocked') : t('admin.stepUp.locked')}
      </span>
      <span className="@[640px]:hidden" aria-hidden>
        {t('admin.stepUp.unlock')}
      </span>
    </Button>
  )
}
