import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AuthFormShell } from '@/features/backend/auth/AuthFormShell'
import { useRouter } from '@/app/router'
import { updateSettings, type ThemeMode } from '@/features/settings/settingsService'
import { PalettePicker } from '@/shared/components/settings/PalettePicker'
import type { PaletteId } from '@/shared/lib/theme/palettes'
import { Button } from '@/shared/components/ui/button'
import { useSettings } from '@/shared/hooks/useSettings'
import { cn } from '@/shared/utils/cn'
import '@/app/pages/settings/palette-i18n'

const THEMES: Array<{ id: ThemeMode; icon: typeof SunIcon; labelKey: string }> = [
  { id: 'light', icon: SunIcon, labelKey: 'settings.light' },
  { id: 'dark', icon: MoonIcon, labelKey: 'settings.dark' },
  { id: 'system', icon: MonitorIcon, labelKey: 'settings.system' },
]

export function OnboardingPage() {
  const { t } = useTranslation()
  const { navigate } = useRouter()
  const settings = useSettings()

  return (
    <AuthFormShell
      title={t('auth.onboardingTitle')}
      subtitle={t('auth.onboardingSubtitle')}
      brandTitle={t('auth.onboardingBrand')}
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-3">
          {THEMES.map(({ id, icon: Icon, labelKey }) => {
            const active = settings?.theme === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => void updateSettings({ theme: id })}
                className={cn(
                  'flex min-h-20 flex-col items-start gap-2 rounded-xl border px-3 py-3 text-left',
                  active ? 'border-primary bg-primary/5' : 'hover:border-primary/40',
                )}
              >
                <Icon className="size-4 text-primary" aria-hidden />
                <span className="text-sm font-medium">{t(labelKey)}</span>
                {active ? <CheckIcon className="size-4 text-primary" /> : null}
              </button>
            )
          })}
        </div>
        {settings ? (
          <PalettePicker
            value={settings.palette}
            onChange={(palette) => void updateSettings({ palette: palette as PaletteId })}
          />
        ) : null}
        <Button
          type="button"
          className="h-10"
          onClick={() => {
            try {
              localStorage.setItem('bt-workspace-onboarding', 'done')
            } catch {
              /* ignore */
            }
            navigate('/')
          }}
        >
          {t('auth.onboardingContinue')}
        </Button>
      </div>
    </AuthFormShell>
  )
}
