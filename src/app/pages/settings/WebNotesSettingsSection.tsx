import '@/tools/productivity/web-notes/i18n'
import { useTranslation } from 'react-i18next'

import { SettingsLinkRow, SettingsRow } from '@/app/pages/settings/ui'
import { WEB_NOTES_ROUTE } from '@/core/webNotes'
import { requestAllSitesAccess } from '@/core/permissions/siteAccess'
import { useWebNotes } from '@/features/webNotes/useWebNotes'
import { Switch } from '@/shared/components/ui/switch'

export function WebNotesSettingsSection() {
  const { t } = useTranslation()
  const { settings, patchSettings } = useWebNotes()
  if (!settings) return null
  return (
    <>
      <SettingsRow
        searchId="webNotesEnabled"
        label={t('webNotes.settings.enabled')}
        description={t('webNotes.settings.enabledHint')}
      >
        <Switch
          checked={settings.enabled}
          onCheckedChange={(enabled) => {
            void (async () => {
              if (enabled) await requestAllSitesAccess()
              await patchSettings({ enabled })
            })()
          }}
          aria-label={t('webNotes.settings.enabled')}
        />
      </SettingsRow>
      <SettingsLinkRow to={WEB_NOTES_ROUTE}>{t('webNotes.settings.manage')}</SettingsLinkRow>
    </>
  )
}
