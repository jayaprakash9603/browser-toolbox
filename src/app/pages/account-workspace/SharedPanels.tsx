import { useTranslation } from 'react-i18next'

import { WorkspacePageHeader } from '@/app/pages/account-workspace/WorkspaceCard'
import { EmailAccountsSection } from '@/tools/career/job-assistant/email/EmailAccountsSection'
import { ProfilePanel } from '@/tools/career/job-assistant/ProfilePanel'
import { ResumePanel } from '@/tools/career/job-assistant/ResumePanel'

export function ProfessionalProfilePage() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 pb-8">
      <WorkspacePageHeader
        title={t('workspace.professional.title')}
        description={t('workspace.professional.description')}
      />
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <ProfilePanel />
      </div>
    </div>
  )
}

export function ResumeDocumentsPage() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 pb-8">
      <WorkspacePageHeader
        title={t('workspace.resume.title')}
        description={t('workspace.resume.description')}
      />
      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <ResumePanel />
      </div>
    </div>
  )
}

export function EmailIntegrationPage() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 pb-8">
      <WorkspacePageHeader
        title={t('workspace.email.title')}
        description={t('workspace.email.description')}
      />
      <div className="overflow-hidden rounded-xl border bg-card p-4 shadow-xs">
        <EmailAccountsSection />
      </div>
    </div>
  )
}
