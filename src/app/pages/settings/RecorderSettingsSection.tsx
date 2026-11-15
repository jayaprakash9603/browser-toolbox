import '@/tools/screenshots/recorder/i18n'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsLinkRow, SettingsRow } from '@/app/pages/settings/ui'
import { recorderFormatSupported } from '@/core/recorder/mime'
import { DEFAULT_RECORDER_SETTINGS, loadRecorderSettings, saveRecorderSettings } from '@/core/recorder/settings'
import type { RecorderSettings } from '@/core/recorder/types'
import { Switch } from '@/shared/components/ui/switch'

const RECORDER_TOOL_ROUTE = '/tools/screenshots/recorder'

function openLibrary() {
  void chrome.tabs.create({ url: chrome.runtime.getURL('recording.html') })
}

export function RecorderSettingsSection() {
  const { t } = useTranslation()
  const [settings, setSettings] = useState<RecorderSettings>(DEFAULT_RECORDER_SETTINGS)

  useEffect(() => {
    void loadRecorderSettings().then(setSettings)
  }, [])

  const patch = (next: Partial<RecorderSettings>) => {
    setSettings((prev) => ({ ...prev, ...next, toolbar: { ...prev.toolbar, ...next.toolbar } }))
    void saveRecorderSettings(next).then(setSettings)
  }

  const active = settings.enabled
  const mp4 = recorderFormatSupported('mp4')

  return (
    <>
      <SettingsRow
        searchId="recorderEnabled"
        label={t('recorder.settings.enabled')}
        description={t('recorder.settings.enabledHint')}
      >
        <Switch
          checked={active}
          onCheckedChange={(on) => patch({ enabled: on })}
          aria-label={t('recorder.settings.enabled')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderFloatingToolbar"
        label={t('recorder.options.floatingToolbar')}
        description={t('recorder.settings.toolbarHint')}
      >
        <Switch
          checked={settings.floatingToolbar}
          disabled={!active}
          onCheckedChange={(on) => patch({ floatingToolbar: on })}
          aria-label={t('recorder.options.floatingToolbar')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderShowTimer"
        label={t('recorder.options.showTimer')}
        description={t('recorder.options.showTimer')}
      >
        <Switch
          checked={settings.showTimer}
          disabled={!active}
          onCheckedChange={(on) => patch({ showTimer: on })}
          aria-label={t('recorder.options.showTimer')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderMic"
        label={t('recorder.options.mic')}
        description={t('recorder.settings.micHint')}
      >
        <Switch
          checked={settings.mic}
          disabled={!active}
          onCheckedChange={(on) => patch({ mic: on })}
          aria-label={t('recorder.options.mic')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderCountdown"
        label={t('recorder.options.countdown')}
        description={t('recorder.settings.countdownHint')}
      >
        <Switch
          checked={settings.countdown}
          disabled={!active}
          onCheckedChange={(on) => patch({ countdown: on })}
          aria-label={t('recorder.options.countdown')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderToolbarCompact"
        label={t('recorder.toolbar.compact')}
        description={t('recorder.toolbar.compact')}
      >
        <Switch
          checked={settings.toolbar.compact}
          disabled={!active || !settings.floatingToolbar}
          onCheckedChange={(on) => patch({ toolbar: { ...settings.toolbar, compact: on } })}
          aria-label={t('recorder.toolbar.compact')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderToolbarAutoHide"
        label={t('recorder.toolbar.autoHide')}
        description={t('recorder.toolbar.autoHide')}
      >
        <Switch
          checked={settings.toolbar.autoHide}
          disabled={!active || !settings.floatingToolbar}
          onCheckedChange={(on) => patch({ toolbar: { ...settings.toolbar, autoHide: on } })}
          aria-label={t('recorder.toolbar.autoHide')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderAskFilename"
        label={t('recorder.options.askFilename')}
        description={t('recorder.options.askFilename')}
      >
        <Switch
          checked={settings.askFilename}
          disabled={!active}
          onCheckedChange={(on) => patch({ askFilename: on })}
          aria-label={t('recorder.options.askFilename')}
        />
      </SettingsRow>
      <SettingsRow
        searchId="recorderNotify"
        label={t('recorder.options.completionNotification')}
        description={t('recorder.options.completionNotification')}
      >
        <Switch
          checked={settings.completionNotification}
          disabled={!active}
          onCheckedChange={(on) => patch({ completionNotification: on })}
          aria-label={t('recorder.options.completionNotification')}
        />
      </SettingsRow>
      {!mp4 && (
        <p className="px-4 py-2 text-xs text-muted-foreground">{t('recorder.options.formatMp4Unavailable')}</p>
      )}
      <SettingsLinkRow to={RECORDER_TOOL_ROUTE}>{t('recorder.settings.openTool')}</SettingsLinkRow>
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[13px] font-medium hover:bg-muted/60"
        onClick={() => openLibrary()}
      >
        {t('recorder.settings.openLibrary')}
      </button>
    </>
  )
}
