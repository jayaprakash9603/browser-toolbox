import {
  ClipboardIcon,
  CpuIcon,
  FormInputIcon,
  GlobeIcon,
  VideoIcon,
  GlobeLockIcon,
  KeyboardIcon,
  MousePointerClickIcon,
  PlugIcon,
  ShieldCheckIcon,
  ShieldIcon,
  Trash2Icon,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clearHistory } from '@/core/clipboard'
import { clearAll as clearStorage, initStorage } from '@/core/storage'
import { clearRecentTools } from '@/features/recent-tools/recentToolsService'
import {
  resetSettings,
  updateSettings,
  type Settings,
} from '@/features/settings/settingsService'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import { NumberField, parseNumberInRange } from '@/shared/components/NumberField'
import { Switch } from '@/shared/components/ui/switch'
import { AdblockSettingsSection } from '@/app/pages/settings/AdblockSettingsSection'
import { FormMemorySettingsSection } from '@/app/pages/settings/FormMemorySettingsSection'
import { RecorderSettingsSection } from '@/app/pages/settings/RecorderSettingsSection'
import { ProtectionSettingsSection } from '@/app/pages/settings/ProtectionSettingsSection'
import { KeyboardShortcutsSettingsCard } from '@/app/pages/settings/KeyboardShortcutsSettingsCard'
import { NetMonitorSettingsSection } from '@/app/pages/settings/NetMonitorSettingsSection'
import { DrawSettingsSection } from '@/app/pages/settings/DrawSettingsSection'
import { WebNotesSettingsSection } from '@/app/pages/settings/WebNotesSettingsSection'
import { PipSettingsSection } from '@/app/pages/settings/PipSettingsSection'
import { ReactDevtoolsSettingsSection } from '@/app/pages/settings/ReactDevtoolsSettingsSection'
import { ContextMenuSettingsSection } from '@/app/pages/settings/ContextMenuSettingsSection'
import { SaveImageAsSettingsSection } from '@/app/pages/settings/SaveImageAsSettingsSection'
import { SiteAccessSettingsSection } from '@/app/pages/settings/SiteAccessSettingsSection'
import { SitesSettingsSection } from '@/app/pages/settings/SitesSettingsSection'
import { BackendIntegrationsSection } from '@/features/backend/settings/IntegrationsSection'
import { SettingsGroup, SettingsRow } from '@/app/pages/settings/ui'
import { useFocusTarget } from '@/shared/hooks/useFocusTarget'
import { useSettings } from '@/shared/hooks/useSettings'
import { useScrollMemory } from '@/app/navigationMemory'

export default function SettingsPage() {
  const { t } = useTranslation()
  useFocusTarget()
  const scrollRef = useScrollMemory<HTMLDivElement>()
  const settings = useSettings()
  const [confirm, setConfirm] = useState<'clipboard' | 'recent' | 'reset' | null>(null)

  useEffect(() => {
    void initStorage()
  }, [])

  if (!settings) return <AppLoadingSkeleton variant="settings" label={t('nav.loading')} />

  const update = async (patch: Partial<Settings>) => {
    await updateSettings(patch)
  }

  const sections: { id: string; icon: LucideIcon; label: string }[] = [
    { id: 'adblock', icon: ShieldCheckIcon, label: t('settings.adblockSection') },
    { id: 'protection', icon: ShieldIcon, label: t('settings.protectionSection') },
    { id: 'integrations', icon: PlugIcon, label: 'Integrations' },
    { id: 'siteAccess', icon: GlobeLockIcon, label: t('settings.siteAccess') },
    { id: 'sites', icon: GlobeIcon, label: t('settings.groupSites') },
    { id: 'features', icon: KeyboardIcon, label: t('settings.groupFeatures') },
    { id: 'contextMenu', icon: MousePointerClickIcon, label: t('settings.contextMenu.title') },
    { id: 'clipboard', icon: ClipboardIcon, label: t('settings.clipboard') },
    { id: 'data', icon: Trash2Icon, label: t('settings.data') },
  ]

  const jump = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' })

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-6 px-1 pb-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('settings.description')}</p>
        </div>
        <nav aria-label={t('settings.jumpTo')} className="flex flex-wrap gap-2">
          {sections.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => jump(id)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Icon className="size-3.5 text-primary" aria-hidden />
              {label}
            </button>
          ))}
        </nav>

        <SettingsGroup
          id="adblock"
          icon={ShieldCheckIcon}
          title={t('settings.adblockSection')}
          description={t('settings.adblockSectionDescription')}
        >
          <AdblockSettingsSection />
        </SettingsGroup>

        <SettingsGroup
          id="protection"
          icon={ShieldIcon}
          title={t('settings.protectionSection')}
          description={t('settings.protectionSectionDescription')}
        >
          <ProtectionSettingsSection />
        </SettingsGroup>

        <BackendIntegrationsSection />

        <SettingsGroup
          id="siteAccess"
          icon={GlobeLockIcon}
          title={t('settings.siteAccess')}
          description={t('settings.siteAccessDescription')}
        >
          <SiteAccessSettingsSection />
        </SettingsGroup>

        <SettingsGroup
          id="sites"
          icon={GlobeIcon}
          title={t('settings.groupSites')}
          description={t('settings.groupSitesDescription')}
        >
          <SitesSettingsSection />
        </SettingsGroup>

        <SettingsGroup
          id="formAutofill"
          icon={FormInputIcon}
          title={t('settings.formAutofillSection')}
          description={t('settings.formAutofillSectionDescription')}
        >
          <FormMemorySettingsSection />
        </SettingsGroup>

        <SettingsGroup
          id="screenRecorder"
          icon={VideoIcon}
          title={t('settings.screenRecorderSection')}
          description={t('settings.screenRecorderSectionDescription')}
        >
          <RecorderSettingsSection />
        </SettingsGroup>

        <SettingsGroup
          id="features"
          icon={CpuIcon}
          title={t('settings.groupFeatures')}
          description={t('settings.groupFeaturesDescription')}
        >
          <KeyboardShortcutsSettingsCard />
          <SaveImageAsSettingsSection />
          <PipSettingsSection />
          <DrawSettingsSection />
          <WebNotesSettingsSection />
          <ReactDevtoolsSettingsSection />
          <NetMonitorSettingsSection />
        </SettingsGroup>

        <SettingsGroup
          id="contextMenu"
          icon={MousePointerClickIcon}
          title={t('settings.contextMenu.title')}
          description={t('settings.contextMenu.description')}
        >
          <ContextMenuSettingsSection />
        </SettingsGroup>

        <SettingsGroup id="clipboard" icon={ClipboardIcon} title={t('settings.clipboard')}>
          <p className="bg-amber-500/10 px-4 py-2.5 text-xs leading-snug text-amber-800 dark:text-amber-300">
            {t('settings.clipboardPrivacy')}
          </p>
          <SettingsRow
            searchId="clipboardHistory"
            label={t('settings.clipboardHistory')}
            description={t('settings.clipboardHistoryDescription')}
          >
            <Switch
              checked={settings.clipboardHistoryEnabled}
              onCheckedChange={(checked) => void update({ clipboardHistoryEnabled: checked })}
              aria-label={t('settings.enableClipboardHistory')}
            />
          </SettingsRow>
          <SettingsRow
            searchId="clipboardCapturePages"
            label={t('settings.clipboardCapturePages')}
            description={t('settings.clipboardCapturePagesDescription')}
          >
            <Switch
              checked={settings.clipboardCaptureFromPages}
              disabled={!settings.clipboardHistoryEnabled}
              onCheckedChange={(checked) => void update({ clipboardCaptureFromPages: checked })}
              aria-label={t('settings.clipboardCapturePages')}
            />
          </SettingsRow>
          <SettingsRow
            searchId="historySize"
            label={t('settings.historySize')}
            description={t('settings.historySizeDescription')}
          >
            <HistorySizeField
              saved={settings.clipboardHistoryLimit}
              label={t('settings.clipboardHistorySize')}
              onCommit={(value) => void update({ clipboardHistoryLimit: value })}
            />
          </SettingsRow>
        </SettingsGroup>

        <SettingsGroup
          id="data"
          icon={Trash2Icon}
          tone="danger"
          title={t('settings.data')}
          description={t('settings.groupDataDescription')}
        >
          <div className="flex flex-col gap-2 p-3">
            <Button variant="outline" size="sm" data-search-id="clearClipboard" onClick={() => setConfirm('clipboard')}>
              {t('settings.clearClipboardHistory')}
            </Button>
            <Button variant="outline" size="sm" data-search-id="clearRecent" onClick={() => setConfirm('recent')}>
              {t('settings.clearRecentTools')}
            </Button>
            <Button variant="destructive" size="sm" data-search-id="resetAll" onClick={() => setConfirm('reset')}>
              {t('settings.resetAll')}
            </Button>
          </div>
        </SettingsGroup>
      </div>

      <ConfirmDialog
        open={confirm === 'clipboard'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('settings.clearHistoryTitle')}
        description={t('settings.clearHistoryDescription')}
        confirmLabel={t('settings.clearHistoryConfirm')}
        destructive
        onConfirm={() => void clearHistory(true)}
      />
      <ConfirmDialog
        open={confirm === 'recent'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('settings.clearRecentTitle')}
        description={t('settings.clearRecentDescription')}
        confirmLabel={t('common.clear')}
        destructive
        onConfirm={() => void clearRecentTools()}
      />
      <ConfirmDialog
        open={confirm === 'reset'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('settings.resetTitle')}
        description={t('settings.resetDescription')}
        confirmLabel={t('settings.resetConfirm')}
        destructive
        onConfirm={() => {
          void clearStorage().then(() => resetSettings())
        }}
      />
    </div>
  )
}
function HistorySizeField({
  saved,
  label,
  onCommit,
}: {
  saved: number
  label: string
  onCommit: (value: number) => void
}) {
  const [text, setText] = useState(String(saved))
  const [seen, setSeen] = useState(saved)
  if (saved !== seen) {
    setSeen(saved)
    setText(String(saved))
  }
  return (
    <NumberField
      value={text}
      min={10}
      max={1000}
      className="w-20"
      ariaLabel={label}
      onChange={(next) => {
        setText(next)
        const parsed = parseNumberInRange(next, 10, 1000)
        if (parsed !== null) onCommit(parsed)
      }}
    />
  )
}
