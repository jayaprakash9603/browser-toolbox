import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  WorkspaceCard,
  WorkspaceCardHeader,
  WorkspaceCardRow,
  WorkspacePageHeader,
} from '@/app/pages/account-workspace/WorkspaceCard'
import { formatBackendError } from '@/core/backend/problem'
import {
  deactivateAccount,
  deleteAccountPermanently,
  useAccountMe,
} from '@/features/backend/account/api'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import { useRouter } from '@/app/router'

export function AccountManagementPage() {
  const { t } = useTranslation()
  const { request } = useBackend()
  const { account, logout, isAuthenticated } = useAuth()
  const { navigate } = useRouter()
  const me = useAccountMe(isAuthenticated)
  const [confirm, setConfirm] = useState<'deactivate' | 'delete' | null>(null)
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)

  if (!account) return null

  const roles = me.data?.roles ?? account.roles
  const status = me.data?.status ?? 'active'

  const runDeactivate = async () => {
    setError(null)
    try {
      await deactivateAccount(request)
      await logout()
      navigate('/auth/login')
    } catch (caught) {
      setError(formatBackendError(caught))
    }
  }

  const runDelete = async () => {
    setError(null)
    try {
      await deleteAccountPermanently(request)
      await logout()
      navigate('/')
    } catch (caught) {
      setError(formatBackendError(caught))
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.management.title')}
        description={t('workspace.management.description')}
      />
      <WorkspaceCard>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">{t('workspace.management.plan')}</h2>
              <Badge variant="secondary">{status}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('workspace.management.planHint', { roles: roles.join(', ') || 'user' })}
            </p>
          </div>
          <Button asChild variant="outline">
            <a href="#/settings#integrations">{t('account.integrations')}</a>
          </Button>
        </div>
      </WorkspaceCard>

      <WorkspaceCard tone="danger">
        <WorkspaceCardHeader
          title={t('workspace.management.danger')}
          description={t('workspace.management.dangerHint')}
          tone="danger"
        />
        {error ? (
          <div className="px-5 pb-2">
            <AuthErrorAlert problem={error} />
          </div>
        ) : null}
        <WorkspaceCardRow
          title={t('workspace.management.deactivate')}
          description={t('workspace.management.deactivateHint')}
          action={
            <Button type="button" variant="outline" onClick={() => setConfirm('deactivate')}>
              {t('workspace.management.deactivateCta')}
            </Button>
          }
        />
        <WorkspaceCardRow
          title={t('workspace.management.delete')}
          description={t('workspace.management.deleteHint')}
          tone="danger"
          action={
            <Button type="button" variant="destructive" onClick={() => setConfirm('delete')}>
              {t('workspace.management.deleteCta')}
            </Button>
          }
        />
      </WorkspaceCard>

      <ConfirmDialog
        open={confirm === 'deactivate'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('workspace.management.deactivate')}
        description={t('workspace.management.deactivateConfirm')}
        confirmLabel={t('workspace.management.deactivateCta')}
        destructive
        onConfirm={() => void runDeactivate()}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('workspace.management.delete')}
        description={t('workspace.management.deleteConfirm')}
        confirmLabel={t('workspace.management.deleteCta')}
        destructive
        onConfirm={() => void runDelete()}
      />
    </div>
  )
}
