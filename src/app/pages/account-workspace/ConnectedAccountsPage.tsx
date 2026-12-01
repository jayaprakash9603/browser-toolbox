import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import {
  WorkspaceCard,
  WorkspaceCardHeader,
  WorkspaceCardRow,
  WorkspacePageHeader,
} from '@/app/pages/account-workspace/WorkspaceCard'
import { useLinkedIdentities } from '@/features/backend/account/api'
import { useAuth } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Badge } from '@/shared/components/ui/badge'
import { useFullProfile, useUpdateFullProfile } from '@/tools/career/job-assistant/api'

export function ConnectedAccountsPage() {
  const { t } = useTranslation()
  const { isAuthenticated, loginWithGoogle } = useAuth()
  const identities = useLinkedIdentities(isAuthenticated)
  const profile = useFullProfile()
  const updateProfile = useUpdateFullProfile()
  const googleLinked = (identities.data ?? []).some((item) => item.provider === 'google')
  const [linkedin, setLinkedin] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const linkedinValue = linkedin ?? profile.data?.linkedin_url ?? ''

  const saveLinkedin = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await updateProfile.mutateAsync({ linkedin_url: linkedinValue.trim() || null })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.connected.title')}
        description={t('workspace.connected.description')}
      />
      <WorkspaceCard>
        <WorkspaceCardRow
          title={t('workspace.connected.google')}
          description={t('workspace.connected.googleHint')}
          action={
            googleLinked ? (
              <Badge variant="secondary">{t('workspace.connected.connected')}</Badge>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loginWithGoogle()}
              >
                {t('auth.continueWithGoogle')}
              </Button>
            )
          }
        />
        <WorkspaceCardRow
          title={t('workspace.connected.microsoft')}
          description={t('workspace.connected.unavailable')}
          action={
            <Button type="button" variant="outline" size="sm" disabled>
              {t('workspace.connected.unavailableCta')}
            </Button>
          }
        />
        <WorkspaceCardRow
          title={t('workspace.connected.github')}
          description={t('workspace.connected.unavailable')}
          action={
            <Button type="button" variant="outline" size="sm" disabled>
              {t('workspace.connected.unavailableCta')}
            </Button>
          }
        />
      </WorkspaceCard>
      <WorkspaceCard>
        <WorkspaceCardHeader title={t('workspace.connected.linkedin')} />
        <form onSubmit={(event) => void saveLinkedin(event)} className="flex flex-col gap-3 px-5 pb-5 sm:flex-row">
          <Input
            value={linkedinValue}
            onChange={(event) => setLinkedin(event.target.value)}
            placeholder="https://linkedin.com/in/…"
          />
          <Button type="submit" disabled={busy} className="shrink-0">
            {busy ? t('account.saving') : t('workspace.saveChanges')}
          </Button>
        </form>
      </WorkspaceCard>
    </div>
  )
}
