import { useTranslation } from 'react-i18next'
import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'

import '@/app/pages/settings/palette-i18n'
import { WorkspaceCard, WorkspacePageHeader } from '@/app/pages/account-workspace/WorkspaceCard'
import { SettingsGroup, SettingsRow } from '@/app/pages/settings/ui'
import {
  updateSettings,
  type Density,
  type ThemeMode,
} from '@/features/settings/settingsService'
import { PalettePicker } from '@/shared/components/settings/PalettePicker'
import type { PaletteId } from '@/shared/lib/theme/palettes'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Switch } from '@/shared/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { useFocusTarget } from '@/shared/hooks/useFocusTarget'
import { useSettings } from '@/shared/hooks/useSettings'
import { cn } from '@/shared/utils/cn'

const THEMES: Array<{ id: ThemeMode; icon: typeof SunIcon; labelKey: string }> = [
  { id: 'light', icon: SunIcon, labelKey: 'settings.light' },
  { id: 'dark', icon: MoonIcon, labelKey: 'settings.dark' },
  { id: 'system', icon: MonitorIcon, labelKey: 'settings.system' },
]

export function AppearanceSettingsPage() {
  const { t } = useTranslation()
  useFocusTarget()
  const settings = useSettings()

  if (!settings) return <AppLoadingSkeleton variant="settings" label={t('nav.loading')} />

  const update = async (patch: Parameters<typeof updateSettings>[0]) => {
    await updateSettings(patch)
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.appearance.title')}
        description={t('workspace.appearance.description')}
      />
      <WorkspaceCard>
        <div className="px-5 py-4">
          <h2 className="text-base font-semibold">{t('workspace.appearance.theme')}</h2>
        </div>
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-3" data-search-id="theme">
          {THEMES.map(({ id, icon: Icon, labelKey }) => {
            const active = settings.theme === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => void update({ theme: id })}
                className={cn(
                  'flex min-h-24 flex-col items-start gap-2 rounded-xl border px-4 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'border-primary bg-primary/5' : 'hover:border-primary/40',
                )}
              >
                <Icon className="size-5 text-primary" aria-hidden />
                <span className="text-sm font-semibold">{t(labelKey)}</span>
                {active ? <CheckIcon className="size-4 text-primary" aria-hidden /> : null}
              </button>
            )
          })}
        </div>
      </WorkspaceCard>

      <SettingsGroup id="appearance-controls" icon={MonitorIcon} title={t('settings.groupAppearance')}>
        <SettingsRow searchId="density" label={t('settings.density')} description={t('settings.densityDescription')}>
          <Select
            value={settings.density}
            onValueChange={(value) => void update({ density: value as Density })}
          >
            <SelectTrigger className="w-[9.5rem]" aria-label={t('settings.density')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="compact">{t('settings.compact')}</SelectItem>
              <SelectItem value="comfortable">{t('settings.comfortable')}</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>
        <SettingsRow
          searchId="showToolAppHeader"
          label={t('settings.showToolAppHeader')}
          description={t('settings.showToolAppHeaderDescription')}
        >
          <Switch
            checked={settings.showToolAppHeader}
            onCheckedChange={(checked) => void update({ showToolAppHeader: checked })}
            aria-label={t('settings.showToolAppHeader')}
          />
        </SettingsRow>
        <SettingsRow
          searchId="reduceMotion"
          label={t('workspace.appearance.reduceMotion')}
          description={t('workspace.appearance.reduceMotionHint')}
        >
          <Switch
            checked={settings.reduceMotion}
            onCheckedChange={(checked) => void update({ reduceMotion: checked })}
            aria-label={t('workspace.appearance.reduceMotion')}
          />
        </SettingsRow>
        <SettingsRow
          searchId="palette"
          stacked
          label={t('settings.palette')}
          description={t('settings.paletteDescription')}
        >
          <div className="@container">
            <PalettePicker
              value={settings.palette}
              onChange={(palette) => void update({ palette: palette as PaletteId })}
            />
          </div>
        </SettingsRow>
      </SettingsGroup>
    </div>
  )
}
