import type { ReactNode } from 'react'

import { AccountWorkspaceShell } from '@/app/pages/account-workspace/AccountWorkspaceShell'
import { AccountManagementPage } from '@/app/pages/account-workspace/AccountManagementPage'
import { AppearanceSettingsPage } from '@/app/pages/account-workspace/AppearanceSettingsPage'
import { ConnectedAccountsPage } from '@/app/pages/account-workspace/ConnectedAccountsPage'
import { JobPreferencesPage } from '@/app/pages/account-workspace/JobPreferencesPage'
import { NotificationSettingsPage } from '@/app/pages/account-workspace/NotificationSettingsPage'
import { PersonalInformationPage } from '@/app/pages/account-workspace/PersonalInformationPage'
import { ProfileOverviewPage } from '@/app/pages/account-workspace/ProfileOverviewPage'
import {
  EmailIntegrationPage,
  ProfessionalProfilePage,
  ResumeDocumentsPage,
} from '@/app/pages/account-workspace/SharedPanels'
import { SecurityPrivacyPage } from '@/app/pages/account-workspace/SecurityPrivacyPage'
import { WorkspaceGate } from '@/app/pages/account-workspace/WorkspaceGate'
import { workspaceNavIdForPath } from '@/app/pages/account-workspace/nav'

export function AccountWorkspaceRoute({
  path,
  toolbox,
}: {
  path: string
  toolbox?: ReactNode
}) {
  const id = workspaceNavIdForPath(path)
  const gated = id !== 'toolbox' && id !== 'appearance'
  const page =
    id === 'overview' ? (
      <ProfileOverviewPage />
    ) : id === 'personal' ? (
      <PersonalInformationPage />
    ) : id === 'professional' ? (
      <ProfessionalProfilePage />
    ) : id === 'resume' ? (
      <ResumeDocumentsPage />
    ) : id === 'preferences' ? (
      <JobPreferencesPage />
    ) : id === 'connected' ? (
      <ConnectedAccountsPage />
    ) : id === 'email' ? (
      <EmailIntegrationPage />
    ) : id === 'security' ? (
      <SecurityPrivacyPage />
    ) : id === 'notifications' ? (
      <NotificationSettingsPage />
    ) : id === 'appearance' ? (
      <AppearanceSettingsPage />
    ) : id === 'management' ? (
      <AccountManagementPage />
    ) : (
      toolbox
    )

  return (
    <AccountWorkspaceShell>
      {gated ? <WorkspaceGate>{page}</WorkspaceGate> : page}
    </AccountWorkspaceShell>
  )
}
