import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { AdminDataTable } from '@/features/admin-console/AdminDataTable'
import { AdminError, AdminPageHeader, AdminStatusPill } from '@/features/admin-console/AdminUi'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { PermissionOut } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'

const STEP_UP_PERMISSIONS = new Set([
  'users.manage',
  'modules.manage',
  'runtime_config.manage',
])

export function PermissionsPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const query = useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: () => admin<PermissionOut[]>('/permissions'),
  })

  if (query.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.permissions.title')} />
  if (query.isError) {
    return <AdminError message={(query.error as Error).message} onRetry={() => void query.refetch()} />
  }

  const rows = (query.data ?? []).map((row) => ({ ...row, id: row.name }))

  return (
    <div>
      <AdminPageHeader title={t('admin.permissions.title')} description={t('admin.permissions.description')} />
      <p className="mb-4 rounded-xl border bg-card px-4 py-3 text-sm shadow-xs">{t('admin.permissions.stepUpBanner')}</p>
      <AdminDataTable
        columns={[
          { id: 'owner', header: t('admin.permissions.colOwner'), cell: (row) => row.owner },
          { id: 'name', header: t('admin.permissions.colPermission'), className: 'font-mono text-xs', cell: (row) => row.name },
          { id: 'description', header: t('admin.permissions.colDescription'), cell: (row) => row.description },
          {
            id: 'admin',
            header: t('admin.permissions.colAdmin'),
            cell: (row) => (row.roles.includes('admin') ? t('admin.yes') : t('admin.no')),
          },
          {
            id: 'user',
            header: t('admin.permissions.colUser'),
            cell: (row) => (row.roles.includes('user') ? t('admin.yes') : t('admin.no')),
          },
          {
            id: 'elevation',
            header: t('admin.permissions.colElevation'),
            cell: (row) =>
              STEP_UP_PERMISSIONS.has(row.name) ? (
                <AdminStatusPill tone="warn">{t('admin.permissions.stepUp')}</AdminStatusPill>
              ) : (
                t('admin.permissions.none')
              ),
          },
        ]}
        rows={rows}
        empty={t('admin.empty')}
      />
    </div>
  )
}
