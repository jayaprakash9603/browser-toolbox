import { Button } from '@msim/components/ui/button'
import { Input } from '@msim/components/ui/input'
import { Textarea } from '@msim/components/ui/textarea'
import { PANEL_INPUT_CLASS, Panel, PanelField, Section } from '@msim/components/app/Section'
import { ToggleRow } from '@msim/components/app/ToggleRow'
import { SelectField } from '@msim/simulator/components/SelectField'
import { X } from 'lucide-react'

import { HIGHLIGHT_COLORS, type WebNoteSettings } from '@/core/webNotes'

import { postToHost } from './bridge'
import { copy } from './copy'

const DASHED = 'rounded-lg border-dashed shadow-none'

export function SettingsPane({
  settings,
  onClose,
}: {
  settings: WebNoteSettings
  onClose: () => void
}) {
  const patch = (partial: Partial<WebNoteSettings>) => postToHost('settings', partial)

  return (
    <div
      className="bg-background scrollbar-thin min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 py-3"
      data-wn-ui="settings"
      style={{ overscrollBehavior: 'contain' }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-foreground text-sm font-semibold tracking-tight">{copy.settings}</h2>
        <Button
          type="button"
          variant="plain"
          size="icon-sm"
          className="rounded-full"
          aria-label="Close settings"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>

      <Section title="General">
        <Panel className={`${DASHED} divide-y`}>
          <ToggleRow
            id="wn-enabled"
            label="Enable Web Notes & Comments"
            checked={settings.enabled}
            onChange={(enabled) => patch({ enabled })}
          />
          <ToggleRow
            id="wn-text-comments"
            label="Enable text comments"
            checked={settings.textCommentsEnabled}
            onChange={(textCommentsEnabled) => patch({ textCommentsEnabled })}
          />
          <ToggleRow
            id="wn-location-notes"
            label="Enable location notes"
            checked={settings.locationNotesEnabled}
            onChange={(locationNotesEnabled) => patch({ locationNotesEnabled })}
          />
          <ToggleRow
            id="wn-selection-toolbar"
            label="Enable selection toolbar"
            checked={settings.selectionToolbarEnabled}
            onChange={(selectionToolbarEnabled) => patch({ selectionToolbarEnabled })}
          />
          <ToggleRow
            id="wn-floating-icon"
            label="Enable floating comment icon"
            checked={settings.floatingSidebarEnabled}
            onChange={(floatingSidebarEnabled) => patch({ floatingSidebarEnabled })}
          />
          <ToggleRow
            id="wn-context-menu"
            label="Enable right-click context menu"
            checked={settings.contextMenuEnabled}
            onChange={(contextMenuEnabled) => patch({ contextMenuEnabled })}
          />
          <ToggleRow
            id="wn-auto-restore"
            label="Automatically restore comments"
            checked={settings.autoRestore}
            onChange={(autoRestore) => patch({ autoRestore })}
          />
          <ToggleRow
            id="wn-remember-sidebar"
            label="Remember sidebar state"
            checked={settings.rememberSidebar}
            onChange={(rememberSidebar) => patch({ rememberSidebar })}
          />
        </Panel>
        <Panel className={DASHED}>
          <PanelField label="Display name" htmlFor="wn-author-name">
            <Input
              id="wn-author-name"
              className={PANEL_INPUT_CLASS}
              value={settings.authorName}
              onChange={(event) => patch({ authorName: event.target.value })}
            />
          </PanelField>
        </Panel>
      </Section>

      <Section title="Appearance">
        <Panel className={`${DASHED} space-y-4`}>
          <SelectField
            id="wn-highlight-color"
            label="Highlight color"
            value={settings.highlightColor}
            onValueChange={(highlightColor) => patch({ highlightColor })}
            options={HIGHLIGHT_COLORS.map((color) => [color.value, color.label])}
          />
          <div className="divide-y">
            <ToggleRow
              id="wn-avatars"
              label="Show author avatars"
              checked={settings.showAuthorAvatar}
              onChange={(showAuthorAvatar) => patch({ showAuthorAvatar })}
            />
            <ToggleRow
              id="wn-show-resolved"
              label="Show resolved comments"
              checked={settings.showResolved}
              onChange={(showResolved) => patch({ showResolved })}
            />
            <ToggleRow
              id="wn-hide-resolved"
              label="Hide resolved highlights"
              checked={settings.hideResolvedHighlights}
              onChange={(hideResolvedHighlights) => patch({ hideResolvedHighlights })}
            />
            <ToggleRow
              id="wn-location-markers"
              label="Show location markers"
              checked={settings.showLocationMarkers}
              onChange={(showLocationMarkers) => patch({ showLocationMarkers })}
            />
            <ToggleRow
              id="wn-in-page"
              label="Show comments on the page"
              checked={settings.inPageCommentsVisible}
              onChange={(inPageCommentsVisible) => patch({ inPageCommentsVisible })}
            />
            <ToggleRow
              id="wn-hover-previews"
              label="Hover comment preview"
              checked={settings.hoverPreviews}
              onChange={(hoverPreviews) => patch({ hoverPreviews })}
            />
          </div>
          <SelectField
            id="wn-card-density"
            label="Card density"
            value={settings.cardDensity}
            onValueChange={(cardDensity) =>
              patch({ cardDensity: cardDensity as WebNoteSettings['cardDensity'] })
            }
            options={[
              ['compact', 'Compact'],
              ['comfortable', 'Comfortable'],
            ]}
          />
        </Panel>
      </Section>

      <Section title="Behavior">
        <Panel className={`${DASHED} space-y-4`}>
          <SelectField
            id="wn-url-mode"
            label="URL matching mode"
            value={settings.urlMatchingMode}
            onValueChange={(urlMatchingMode) =>
              patch({ urlMatchingMode: urlMatchingMode as WebNoteSettings['urlMatchingMode'] })
            }
            options={[
              ['exact', 'Exact URL'],
              ['normalized', 'Ignore tracking parameters'],
              ['domain', 'Entire domain'],
            ]}
          />
          <div className="divide-y">
            <ToggleRow
              id="wn-confirm-delete"
              label="Confirm before deleting"
              checked={settings.confirmDelete}
              onChange={(confirmDelete) => patch({ confirmDelete })}
            />
            <ToggleRow
              id="wn-auto-scroll"
              label="Automatically scroll to comment"
              checked={settings.autoScroll}
              onChange={(autoScroll) => patch({ autoScroll })}
            />
            <ToggleRow
              id="wn-highlight-active"
              label="Highlight active comment"
              checked={settings.highlightActive}
              onChange={(highlightActive) => patch({ highlightActive })}
            />
          </div>
        </Panel>
      </Section>

      <Section title="Shortcuts">
        <Panel className={`${DASHED} divide-y`}>
          <ToggleRow
            id="wn-shortcuts"
            label="Enable keyboard shortcuts"
            checked={settings.keyboardShortcutsEnabled}
            onChange={(keyboardShortcutsEnabled) => patch({ keyboardShortcutsEnabled })}
          />
        </Panel>
        <p className="text-muted-foreground text-xs leading-relaxed">{copy.shortcutComment}</p>
        <p className="text-muted-foreground text-xs leading-relaxed">{copy.shortcutNote}</p>
        <p className="text-muted-foreground text-xs leading-relaxed">{copy.shortcutToggle}</p>
      </Section>

      <Section title="Privacy" description={copy.localOnly}>
        <Panel className={`${DASHED} space-y-4`}>
          <ToggleRow
            id="wn-incognito"
            label="Disable on Incognito pages"
            checked={settings.disableOnIncognito}
            onChange={(disableOnIncognito) => patch({ disableOnIncognito })}
          />
          <PanelField label="Excluded websites" htmlFor="wn-excluded">
            <Textarea
              id="wn-excluded"
              rows={4}
              className="bg-card min-h-24 resize-none text-xs"
              value={settings.excludedDomains.join('\n')}
              onChange={(event) =>
                patch({
                  excludedDomains: event.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                })
              }
            />
          </PanelField>
        </Panel>
      </Section>

      <Section title="Storage">
        <Panel className={DASHED}>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Comments are stored per page in Chrome local storage. Import, export, and cleanup live in
            the Web Notes panel.
          </p>
        </Panel>
      </Section>
    </div>
  )
}
