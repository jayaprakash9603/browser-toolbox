import '@/tools/design/draw/i18n'
import { useTranslation } from 'react-i18next'

import { SettingsLinkRow, SettingsRow } from '@/app/pages/settings/ui'
import { Switch } from '@/shared/components/ui/switch'
import { usePageDrawMovableToolbar } from '@/tools/design/draw/usePageDrawSeeThrough'

const DRAW_TOOL_ROUTE = '/tools/design/draw'

export function DrawSettingsSection() {
  const { t } = useTranslation()
  const [movableToolbar, setMovableToolbar] = usePageDrawMovableToolbar()
  return (
    <>
      <SettingsRow
        searchId="drawMovableToolbar"
        label={t('draw.movableToolbar')}
        description={t('draw.movableToolbarHint')}
      >
        <Switch
          checked={movableToolbar}
          onCheckedChange={(on) => void setMovableToolbar(on)}
          aria-label={t('draw.movableToolbar')}
        />
      </SettingsRow>
      <SettingsLinkRow to={DRAW_TOOL_ROUTE}>{t('draw.settingsLink')}</SettingsLinkRow>
    </>
  )
}
