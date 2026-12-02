import { useTranslation } from 'react-i18next'

import { HIGHLIGHT_COLORS, type WebNoteSettings } from '@/core/webNotes'
import { Switch } from '@/shared/components/ui/switch'
import { SettingsRow } from '@/app/pages/settings/ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { Input } from '@/shared/components/ui/input'

export function WebNotesSettingsForm({
  settings,
  onChange,
}: {
  settings: WebNoteSettings
  onChange: (patch: Partial<WebNoteSettings>) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="mb-2 text-sm font-semibold">{t('webNotes.section.general')}</h2>
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          <SettingsRow searchId="webNotesEnabled" label={t('webNotes.settings.enabled')} description={t('webNotes.settings.enabledHint')}>
            <Switch checked={settings.enabled} onCheckedChange={(enabled) => onChange({ enabled })} aria-label={t('webNotes.settings.enabled')} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.textComments')} description={t('webNotes.field.textCommentsHint')}>
            <Switch checked={settings.textCommentsEnabled} onCheckedChange={(textCommentsEnabled) => onChange({ textCommentsEnabled })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.locationNotes')} description={t('webNotes.field.locationNotesHint')}>
            <Switch checked={settings.locationNotesEnabled} onCheckedChange={(locationNotesEnabled) => onChange({ locationNotesEnabled })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.contextMenu')}>
            <Switch checked={settings.contextMenuEnabled} onCheckedChange={(contextMenuEnabled) => onChange({ contextMenuEnabled })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.selectionToolbar')}>
            <Switch checked={settings.selectionToolbarEnabled} onCheckedChange={(selectionToolbarEnabled) => onChange({ selectionToolbarEnabled })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.floatingIcon')} description={t('webNotes.field.floatingIconHint')}>
            <Switch checked={settings.floatingSidebarEnabled} onCheckedChange={(floatingSidebarEnabled) => onChange({ floatingSidebarEnabled })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.autoRestore')}>
            <Switch checked={settings.autoRestore} onCheckedChange={(autoRestore) => onChange({ autoRestore })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.rememberSidebar')}>
            <Switch checked={settings.rememberSidebar} onCheckedChange={(rememberSidebar) => onChange({ rememberSidebar })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.author')} stacked>
            <Input value={settings.authorName} onChange={(event) => onChange({ authorName: event.target.value })} />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t('webNotes.section.appearance')}</h2>
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          <SettingsRow label={t('webNotes.field.highlightColor')} stacked>
            <Select value={settings.highlightColor} onValueChange={(highlightColor) => onChange({ highlightColor })}>
              <SelectTrigger className="w-[9.5rem]" aria-label={t('webNotes.field.highlightColor')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HIGHLIGHT_COLORS.map((color) => (
                  <SelectItem key={color.id} value={color.value}>
                    {color.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.avatars')}>
            <Switch checked={settings.showAuthorAvatar} onCheckedChange={(showAuthorAvatar) => onChange({ showAuthorAvatar })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.showResolved')}>
            <Switch checked={settings.showResolved} onCheckedChange={(showResolved) => onChange({ showResolved })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.hideResolvedHighlights')}>
            <Switch checked={settings.hideResolvedHighlights} onCheckedChange={(hideResolvedHighlights) => onChange({ hideResolvedHighlights })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.markers')}>
            <Switch checked={settings.showLocationMarkers} onCheckedChange={(showLocationMarkers) => onChange({ showLocationMarkers })} />
          </SettingsRow>
          <SettingsRow
            label={t('webNotes.field.inPageComments')}
            description={t('webNotes.field.inPageCommentsHint')}
          >
            <Switch
              checked={settings.inPageCommentsVisible}
              onCheckedChange={(inPageCommentsVisible) => onChange({ inPageCommentsVisible })}
            />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.previews')}>
            <Switch checked={settings.hoverPreviews} onCheckedChange={(hoverPreviews) => onChange({ hoverPreviews })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.density')} stacked>
            <Select value={settings.cardDensity} onValueChange={(cardDensity) => onChange({ cardDensity: cardDensity as WebNoteSettings['cardDensity'] })}>
              <SelectTrigger className="w-[9.5rem]" aria-label={t('webNotes.field.density')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">{t('webNotes.field.compact')}</SelectItem>
                <SelectItem value="comfortable">{t('webNotes.field.comfortable')}</SelectItem>
              </SelectContent>
            </Select>
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t('webNotes.section.behavior')}</h2>
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          <SettingsRow label={t('webNotes.field.urlMode')} description={t('webNotes.field.urlModeHint')} stacked>
            <Select value={settings.urlMatchingMode} onValueChange={(urlMatchingMode) => onChange({ urlMatchingMode: urlMatchingMode as WebNoteSettings['urlMatchingMode'] })}>
              <SelectTrigger className="w-[14rem]" aria-label={t('webNotes.field.urlMode')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="exact">{t('webNotes.field.urlExact')}</SelectItem>
                <SelectItem value="normalized">{t('webNotes.field.urlNormalized')}</SelectItem>
                <SelectItem value="domain">{t('webNotes.field.urlDomain')}</SelectItem>
              </SelectContent>
            </Select>
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.autoScroll')}>
            <Switch checked={settings.autoScroll} onCheckedChange={(autoScroll) => onChange({ autoScroll })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.highlightActive')}>
            <Switch checked={settings.highlightActive} onCheckedChange={(highlightActive) => onChange({ highlightActive })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.confirmDelete')}>
            <Switch checked={settings.confirmDelete} onCheckedChange={(confirmDelete) => onChange({ confirmDelete })} />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t('webNotes.section.shortcuts')}</h2>
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          <SettingsRow label={t('webNotes.field.shortcuts')}>
            <Switch checked={settings.keyboardShortcutsEnabled} onCheckedChange={(keyboardShortcutsEnabled) => onChange({ keyboardShortcutsEnabled })} />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t('webNotes.section.privacy')}</h2>
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          <SettingsRow label={t('webNotes.field.local')} description={t('webNotes.field.localHint')}>
            <Switch checked disabled />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.incognito')}>
            <Switch checked={settings.disableOnIncognito} onCheckedChange={(disableOnIncognito) => onChange({ disableOnIncognito })} />
          </SettingsRow>
          <SettingsRow label={t('webNotes.field.excluded')} description={t('webNotes.field.excludedHint')} stacked>
            <textarea
              className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={settings.excludedDomains.join('\n')}
              onChange={(event) =>
                onChange({
                  excludedDomains: event.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                })
              }
            />
          </SettingsRow>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t('webNotes.section.storage')}</h2>
        <p className="text-xs text-muted-foreground">{t('webNotes.field.localHint')}</p>
      </section>
    </div>
  )
}
