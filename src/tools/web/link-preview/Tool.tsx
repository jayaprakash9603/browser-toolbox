import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { STORAGE_KEYS } from '@/core/constants'
import { LINK_PREVIEW_LIMITS, DEFAULT_LINK_PREVIEW_SETTINGS } from '@/core/link-preview/constants'
import {
  clearLinkPreviewHistory,
  loadLinkPreviewHistory,
  loadLinkPreviewSettings,
  normalizeLinkPreviewSettings,
  removeHistoryEntry,
  searchHistory,
  updateLinkPreviewSettings,
} from '@/core/link-preview/settings'
import {
  cookiesPermissionGranted,
  requestCookiesPermission,
} from '@/core/security-center/cookieService'
import { parseShortcut } from '@/core/link-preview/shortcut'
import type {
  LinkPreviewHistoryEntry,
  LinkPreviewPosition,
  LinkPreviewSettings,
  LinkPreviewSizePreset,
  LinkPreviewTheme,
} from '@/core/link-preview/types'
import { ToolPage } from '@/shared/components/ToolPage'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { Switch } from '@/shared/components/ui/switch'

import { useWebTool } from '../_shared'

function useLinkPreviewSettings() {
  const [settings, setSettings] = useState<LinkPreviewSettings | null>(null)

  useEffect(() => {
    let alive = true
    void loadLinkPreviewSettings().then((value) => {
      if (alive) setSettings(value)
    })
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !(STORAGE_KEYS.linkPreview in changes)) return
      setSettings(normalizeLinkPreviewSettings(changes[STORAGE_KEYS.linkPreview].newValue))
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => {
      alive = false
      chrome.storage.onChanged.removeListener(onChanged)
    }
  }, [])

  const update = useCallback((patch: Partial<LinkPreviewSettings>) => {
    setSettings((prev) => (prev ? normalizeLinkPreviewSettings({ ...prev, ...patch }) : prev))
    void updateLinkPreviewSettings(patch)
  }, [])

  return { settings, update }
}

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-lg border bg-card p-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      <div className="mt-2 grid gap-2">{children}</div>
    </section>
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex items-start justify-between gap-3 text-xs">
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={label} />
    </label>
  )
}

function NumberRow({
  label,
  value,
  limits,
  unit,
  onChange,
}: {
  label: string
  value: number
  limits: readonly [number, number]
  unit: string
  onChange: (value: number) => void
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs">
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-1">
        <Input
          type="number"
          className="h-7 w-24 text-right"
          min={limits[0]}
          max={limits[1]}
          value={value}
          onChange={(event) => {
            const next = Number(event.target.value)
            if (Number.isFinite(next)) onChange(next)
          }}
        />
        <span className="text-muted-foreground">{unit}</span>
      </span>
    </label>
  )
}

function SelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs">
      <span className="font-medium">{label}</span>
      <Select value={value} onValueChange={(next) => onChange(next as T)}>
        <SelectTrigger className="h-7 w-44 text-xs" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="text-xs">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

function ShortcutRow({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  const valid = parseShortcut(draft) !== null
  return (
    <label className="flex items-center justify-between gap-3 text-xs">
      <span className="font-medium">Keyboard shortcut</span>
      <span className="flex items-center gap-2">
        <Input
          className="h-7 w-24 font-mono"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => valid && onChange(draft.trim())}
          aria-invalid={!valid}
          placeholder="Alt+L"
        />
        {!valid && <span className="text-destructive">Use Ctrl/Alt/Shift/Meta + one key</span>}
      </span>
    </label>
  )
}

function HistoryPanel({
  enabled,
  onToggle,
}: {
  enabled: boolean
  onToggle: (value: boolean) => void
}) {
  const [entries, setEntries] = useState<LinkPreviewHistoryEntry[]>([])
  const [query, setQuery] = useState('')

  const refresh = useCallback(() => {
    void loadLinkPreviewHistory().then(setEntries)
  }, [])

  useEffect(() => {
    refresh()
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && STORAGE_KEYS.linkPreviewHistory in changes) refresh()
    }
    chrome.storage.onChanged.addListener(onChanged)
    return () => chrome.storage.onChanged.removeListener(onChanged)
  }, [refresh])

  const visible = useMemo(() => searchHistory(entries, query), [entries, query])

  const reopen = async (url: string) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab?.id == null) return
    await chrome.tabs
      .sendMessage(tab.id, { type: 'LINK_PREVIEW_OPEN', url }, { frameId: 0 })
      .catch(() => {
        void chrome.tabs.create({ url })
      })
  }

  return (
    <Section
      title="History"
      description="Off by default. When on, previewed URLs are stored locally on this device, never sent anywhere."
    >
      <ToggleRow label="Keep preview history" checked={enabled} onChange={onToggle} />
      {enabled && (
        <>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search history"
          />
          {visible.length === 0 ? (
            <p className="text-xs text-muted-foreground">No previews recorded yet.</p>
          ) : (
            <ul className="grid max-h-56 gap-1 overflow-auto">
              {visible.map((entry) => (
                <li
                  key={entry.url}
                  className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{entry.title || entry.url}</span>
                    <span className="block truncate font-mono text-muted-foreground">
                      {entry.url}
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void reopen(entry.url)}>
                    Reopen
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${entry.url}`}
                    onClick={async () => {
                      const next = removeHistoryEntry(entries, entry.url)
                      setEntries(next)
                      await chrome.storage.local.set({ [STORAGE_KEYS.linkPreviewHistory]: next })
                    }}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div>
            <Button
              size="sm"
              variant="outline"
              disabled={entries.length === 0}
              onClick={() => void clearLinkPreviewHistory()}
            >
              Clear history
            </Button>
          </div>
        </>
      )}
    </Section>
  )
}

const POSITION_OPTIONS: { value: LinkPreviewPosition; label: string }[] = [
  { value: 'auto', label: 'Automatic (most room)' },
  { value: 'below', label: 'Below link' },
  { value: 'above', label: 'Above link' },
  { value: 'right', label: 'Right of link' },
  { value: 'left', label: 'Left of link' },
]

const THEME_OPTIONS: { value: LinkPreviewTheme; label: string }[] = [
  { value: 'system', label: 'Follow system' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const SIZE_PRESET_OPTIONS: { value: LinkPreviewSizePreset; label: string }[] = [
  { value: 'small', label: 'Small 560×420' },
  { value: 'medium', label: 'Medium 720×560' },
  { value: 'large', label: 'Large 1000×720' },
  { value: 'xlarge', label: 'Extra large 1280×860' },
  { value: 'custom', label: 'Custom' },
]

export default function LinkPreviewTool() {
  const tool = useWebTool('web.link-preview')
  const { settings, update } = useLinkPreviewSettings()
  const [cookiesGranted, setCookiesGranted] = useState<boolean | null>(null)

  useEffect(() => {
    void cookiesPermissionGranted().then(setCookiesGranted)
  }, [])

  if (!settings) {
    return (
      <ToolPage tool={tool}>
        <p className="text-xs text-muted-foreground">Loading settings…</p>
      </ToolPage>
    )
  }

  return (
    <ToolPage tool={tool}>
      <div className="grid gap-3">
        <Section
          title="General"
          description="Preview links without leaving the page. Remote pages load only after you hover, click, press the shortcut, or choose the menu item."
        >
          <ToggleRow
            label="Enable Link Preview"
            hint="Turns on the link listeners on web pages. Enabling it may ask for cookie access for signed-in previews."
            checked={settings.enabled}
            onChange={(enabled) => {
              if (!enabled) {
                update({ enabled: false })
                return
              }
              void requestCookiesPermission().then((granted) => {
                update({ enabled: true, ...(granted ? {} : { useSessionCookies: false }) })
              })
            }}
          />
          <ToggleRow
            label="Hover to preview"
            hint="Automatically show a preview after the hover delay."
            checked={settings.hoverEnabled}
            disabled={!settings.enabled}
            onChange={(hoverEnabled) => update({ hoverEnabled })}
          />
          <ToggleRow
            label="Keyboard preview"
            hint="Hover or focus a link and press the shortcut. Escape closes the preview."
            checked={settings.keyboardEnabled}
            disabled={!settings.enabled}
            onChange={(keyboardEnabled) => update({ keyboardEnabled })}
          />
          <ShortcutRow
            key={settings.keyboardShortcut}
            value={settings.keyboardShortcut}
            onChange={(keyboardShortcut) => update({ keyboardShortcut })}
          />
          <ToggleRow
            label="Right-click: Preview This Link"
            hint="Adds Browser Toolbox → Preview This Link to the menu on links."
            checked={settings.contextMenuEnabled}
            disabled={!settings.enabled}
            onChange={(contextMenuEnabled) => update({ contextMenuEnabled })}
          />
        </Section>

        <Section
          title="Hover behaviour"
          description="Delays are applied before a preview opens or closes."
        >
          <NumberRow
            label="Hover delay"
            value={settings.hoverDelayMs}
            limits={LINK_PREVIEW_LIMITS.hoverDelayMs}
            unit="ms"
            onChange={(value) => update({ hoverDelayMs: value })}
          />
          <NumberRow
            label="Close delay"
            value={settings.closeDelayMs}
            limits={LINK_PREVIEW_LIMITS.closeDelayMs}
            unit="ms"
            onChange={(value) => update({ closeDelayMs: value })}
          />
          <SelectRow
            label="Preview position"
            value={settings.position}
            options={POSITION_OPTIONS}
            onChange={(position) => update({ position })}
          />
          <ToggleRow
            label="Close when the pointer leaves"
            hint="Applies to unpinned previews after the close delay."
            checked={settings.closeOnPointerLeave}
            onChange={(closeOnPointerLeave) => update({ closeOnPointerLeave })}
          />
          <ToggleRow
            label="Keep pinned previews open"
            hint="Pinned previews ignore pointer movement."
            checked={settings.keepPinnedOpen}
            onChange={(keepPinnedOpen) => update({ keepPinnedOpen })}
          />
        </Section>

        <Section title="Appearance">
          <SelectRow
            label="Default mode"
            value={settings.defaultMode}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'expanded', label: 'Expanded' },
            ]}
            onChange={(defaultMode) => update({ defaultMode })}
          />
          <SelectRow
            label="Preview size"
            value={settings.sizePreset}
            options={SIZE_PRESET_OPTIONS}
            onChange={(sizePreset) => update({ sizePreset })}
          />
          {settings.sizePreset === 'custom' && (
            <>
              <NumberRow
                label="Custom width"
                value={settings.width}
                limits={LINK_PREVIEW_LIMITS.width}
                unit="px"
                onChange={(value) => update({ width: value })}
              />
              <NumberRow
                label="Custom height"
                value={settings.height}
                limits={LINK_PREVIEW_LIMITS.height}
                unit="px"
                onChange={(value) => update({ height: value })}
              />
            </>
          )}
          <SelectRow
            label="Theme"
            value={settings.theme}
            options={THEME_OPTIONS}
            onChange={(theme) => update({ theme })}
          />
          <ToggleRow
            label="Animations"
            checked={settings.animations}
            onChange={(animations) => update({ animations })}
          />
        </Section>

        <Section
          title="Content types"
          description="Each type can be turned off. Turned-off links show a short explanation instead."
        >
          <ToggleRow
            label="Websites"
            hint="Embedded when the site allows it."
            checked={settings.contentWebsite}
            onChange={(contentWebsite) => update({ contentWebsite })}
          />
          <ToggleRow
            label="Local HTML"
            hint="Needs file access; usually shown as a direct-open fallback."
            checked={settings.contentLocalHtml}
            onChange={(contentLocalHtml) => update({ contentLocalHtml })}
          />
          <ToggleRow
            label="PDF"
            checked={settings.contentPdf}
            onChange={(contentPdf) => update({ contentPdf })}
          />
          <ToggleRow
            label="Images"
            checked={settings.contentImage}
            onChange={(contentImage) => update({ contentImage })}
          />
          <ToggleRow
            label="Video"
            hint="Never autoplays."
            checked={settings.contentVideo}
            onChange={(contentVideo) => update({ contentVideo })}
          />
          <ToggleRow
            label="Detect content type from the URL"
            checked={settings.autoDetectContentType}
            onChange={(autoDetectContentType) => update({ autoDetectContentType })}
          />
          <ToggleRow
            label="Open unsupported links in a new tab"
            hint="Applies to explicit activation (shortcut, right-click menu)."
            checked={settings.openUnsupportedInNewTab}
            onChange={(openUnsupportedInNewTab) => update({ openUnsupportedInNewTab })}
          />
        </Section>

        <HistoryPanel
          enabled={settings.historyEnabled}
          onToggle={(historyEnabled) => update({ historyEnabled })}
        />

        <Section title="Privacy and performance">
          <ToggleRow
            label="Use signed-in site sessions"
            hint="Reuses the linked site’s cookies for authenticated pages and their CSS, scripts, and data. The browser will ask for cookie access the first time."
            checked={settings.useSessionCookies}
            onChange={(useSessionCookies) => {
              if (!useSessionCookies) {
                update({ useSessionCookies: false })
                return
              }
              void requestCookiesPermission().then((granted) => {
                setCookiesGranted(granted)
                if (granted) update({ useSessionCookies: true })
              })
            }}
          />
          {settings.useSessionCookies && cookiesGranted === false && (
            <Button
              size="sm"
              variant="outline"
              className="justify-self-start"
              onClick={() =>
                void requestCookiesPermission().then((granted) => {
                  setCookiesGranted(granted)
                  if (granted) update({ useSessionCookies: true })
                })
              }
            >
              Allow cookie access
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Metadata is cached in memory for 10 minutes and cleared on page reload. Nothing is sent
            to third parties; favicons come from the linked site only once its preview opens.
            Previews unload when closed and media stops.
          </p>
          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void update({ ...DEFAULT_LINK_PREVIEW_SETTINGS, enabled: settings.enabled })
              }
            >
              Restore defaults
            </Button>
          </div>
        </Section>
      </div>
    </ToolPage>
  )
}
