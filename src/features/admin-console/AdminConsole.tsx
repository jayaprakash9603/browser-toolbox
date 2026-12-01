import { useTranslation } from 'react-i18next'

import { AuthGate } from '@/features/backend/AuthGate'
import { useAuth, useToolAvailability } from '@/features/backend/hooks'
import { AdminShell } from '@/features/admin-console/AdminShell'
import { AdminStepUpProvider } from '@/features/admin-console/AdminStepUp'
import { adminNavIdForPath } from '@/features/admin-console/nav'
import { AuditPanel } from '@/features/admin-console/panels/AuditPanel'
import { FlagsPanel } from '@/features/admin-console/panels/FlagsPanel'
import { HealthPanel } from '@/features/admin-console/panels/HealthPanel'
import { ModulesPanel } from '@/features/admin-console/panels/ModulesPanel'
import { OverviewPanel } from '@/features/admin-console/panels/OverviewPanel'
import { PermissionsPanel } from '@/features/admin-console/panels/PermissionsPanel'
import { RuntimePanel } from '@/features/admin-console/panels/RuntimePanel'
import { UsersPanel } from '@/features/admin-console/panels/UsersPanel'
import { useRouter } from '@/app/router'

export function AdminConsole() {
  const { t } = useTranslation()
  const { path } = useRouter()
  const { account } = useAuth()
  const availability = useToolAvailability('admin.console')
  const isAdmin = (account?.roles?.includes('admin') ?? false) || availability?.status === 'available'
  const tab = adminNavIdForPath(path)

  return (
    <AuthGate>
      {!isAdmin ? (
        <p className="p-6 text-sm text-muted-foreground">{t('admin.denied')}</p>
      ) : (
        <AdminStepUpProvider>
          <AdminShell>
            {tab === 'overview' && <OverviewPanel />}
            {tab === 'users' && <UsersPanel />}
            {tab === 'modules' && <ModulesPanel />}
            {tab === 'flags' && <FlagsPanel />}
            {tab === 'runtime' && <RuntimePanel />}
            {tab === 'health' && <HealthPanel />}
            {tab === 'audit' && <AuditPanel />}
            {tab === 'permissions' && <PermissionsPanel />}
          </AdminShell>
        </AdminStepUpProvider>
      )}
    </AuthGate>
  )
}
