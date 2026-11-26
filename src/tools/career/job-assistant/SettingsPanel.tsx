import {
  GlobeIcon,
  PlusIcon,
  RadarIcon,
  RotateCcwIcon,
  ShieldBanIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  DEFAULT_CONFIDENCE_WEIGHTS,
  DEFAULT_DETECTION_SETTINGS,
  type ConfidenceWeights,
  type DetectionSettings,
  type PortalPattern,
} from '@/core/jobDetection'
import { sendMessage } from '@/core/messaging'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Switch } from '@/shared/components/ui/switch'

import { EmailAccountsSection } from './email/EmailAccountsSection'

const WEIGHT_LABELS: Array<{ key: keyof ConfidenceWeights; label: string; hint: string }> = [
  { key: 'recognizedPortal', label: 'Portal / ATS domain match', hint: '55+ built-in portals & careers URLs' },
  { key: 'jobTitle', label: 'Job title detected', hint: 'JSON-LD, headings & portal selectors' },
  { key: 'companyName', label: 'Company identity detected', hint: 'Structured data, host & DOM' },
  { key: 'jobDescription', label: 'Job description section', hint: 'Substantial posting content' },
  { key: 'applicationForm', label: 'Application form detected', hint: 'Native + ARIA/Shadow DOM forms' },
  { key: 'candidateFieldsPopulated', label: 'Candidate fields populated', hint: 'Non-empty fields (values never read)' },
  { key: 'resumeUploaded', label: 'Resume file upload', hint: 'File input or dropzone upload' },
  { key: 'applicationQuestionsCompleted', label: 'Application questions answered', hint: 'Eligibility / EOE / work-auth fields' },
  { key: 'submissionButtonInteracted', label: 'Submit button clicked', hint: 'Final submit button intent' },
  { key: 'confirmationMessage', label: 'Confirmation screen / toast', hint: 'Thank-you banner + reference IDs' },
]

export function SettingsPanel() {
  const [settings, setSettings] = useState<DetectionSettings>(DEFAULT_DETECTION_SETTINGS)
  const [saving, setSaving] = useState(false)
  const [newPortalName, setNewPortalName] = useState('')
  const [newPortalHost, setNewPortalHost] = useState('')
  const [newBlockedDomain, setNewBlockedDomain] = useState('')

  useEffect(() => {
    let active = true
    void sendMessage<DetectionSettings>({ type: 'JOB_DETECTOR_GET_SETTINGS' }).then((res) => {
      if (active && res) {
        setSettings(res)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const applyPatch = async (patch: Partial<DetectionSettings>) => {
    setSaving(true)
    const optimistic: DetectionSettings = {
      ...settings,
      ...patch,
      weights: { ...settings.weights, ...(patch.weights ?? {}) },
    }
    setSettings(optimistic)
    try {
      const res = await sendMessage<DetectionSettings>({
        type: 'JOB_DETECTOR_UPDATE_SETTINGS',
        patch,
      })
      if (res) setSettings(res)
    } finally {
      setSaving(false)
    }
  }

  const addCustomPortal = () => {
    const host = newPortalHost.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
    if (!host) return
    const entry: PortalPattern = {
      id: `custom-${Date.now()}`,
      name: newPortalName.trim() || host,
      hostPattern: host,
    }
    setNewPortalName('')
    setNewPortalHost('')
    void applyPatch({ customPortals: [...settings.customPortals, entry] })
  }

  const removeCustomPortal = (id: string) => {
    void applyPatch({
      customPortals: settings.customPortals.filter((item) => item.id !== id),
    })
  }

  const addBlockedDomain = () => {
    const domain = newBlockedDomain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
    if (!domain || settings.blockedDomains.includes(domain)) return
    setNewBlockedDomain('')
    void applyPatch({ blockedDomains: [...settings.blockedDomains, domain] })
  }

  const removeBlockedDomain = (domain: string) => {
    void applyPatch({
      blockedDomains: settings.blockedDomains.filter((d) => d !== domain),
    })
  }

  return (
    <div className="space-y-4 p-4 md:p-5">
      {/* Detection Controls */}
      <section className="space-y-3 rounded-lg border border-border/60 bg-card/40 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <RadarIcon className="size-4 text-primary" />
              Automatic Application Detection
            </h3>
            <p className="mt-0.5 text-muted-foreground">
              Detects job postings, application forms, resume uploads, and confirmations across 55+ portals and company career sites. Never reads passwords, OTPs, or personal field values.
            </p>
          </div>
          {saving ? (
            <Badge variant="secondary" className="text-xs">
              Saving…
            </Badge>
          ) : null}
        </div>

        <div className="space-y-2.5 border-t border-border/40 pt-2.5">
          <SettingToggle
            label="Enable automatic job tracking"
            description="Monitors open browser tabs for job pages and application submissions."
            checked={settings.enabled}
            onChange={(enabled) => void applyPatch({ enabled })}
          />
          <SettingToggle
            label="Show non-intrusive in-page status pill"
            description="Displays a Shadow DOM floating badge showing tracking progress & confirmation."
            checked={settings.showInPageIndicator}
            onChange={(showInPageIndicator) => void applyPatch({ showInPageIndicator })}
          />
          <SettingToggle
            label="Prompt on weak submission signals"
            description="Asks you to confirm or save draft when confidence is medium."
            checked={settings.promptOnWeakSignal}
            onChange={(promptOnWeakSignal) => void applyPatch({ promptOnWeakSignal })}
          />
          <SettingToggle
            label="Desktop notifications"
            description="Shows browser notifications when an application is confirmed."
            checked={settings.desktopNotifications}
            onChange={(desktopNotifications) => void applyPatch({ desktopNotifications })}
          />
          <SettingToggle
            label="Local AI page classification fallback (Ollama)"
            description="Sends a sanitized, value-free page outline to your local Ollama server on ambiguous pages."
            checked={settings.aiClassificationEnabled}
            onChange={(aiClassificationEnabled) => void applyPatch({ aiClassificationEnabled })}
          />
        </div>
      </section>

      {/* Custom Portal URLs & Domain Blocklist */}
      <div className="grid gap-3 md:grid-cols-2">
        <section className="space-y-2.5 rounded-lg border border-border/60 bg-card/40 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <GlobeIcon className="size-3.5" />
            Custom Job Portal Domains
          </h4>
          <p className="text-xs text-muted-foreground">
            Add internal or niche job boards (e.g. <code>careers.mycompany.com</code>).
          </p>
          <div className="flex gap-1.5">
            <Input
              value={newPortalName}
              onChange={(e) => setNewPortalName(e.target.value)}
              placeholder="Label (optional)"
              className="h-8 w-28 text-xs"
            />
            <Input
              value={newPortalHost}
              onChange={(e) => setNewPortalHost(e.target.value)}
              placeholder="careers.company.com"
              className="h-8 flex-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 px-2"
              onClick={addCustomPortal}
            >
              <PlusIcon className="size-3.5" />
            </Button>
          </div>
          {settings.customPortals.length > 0 ? (
            <ul className="space-y-1">
              {settings.customPortals.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded bg-muted/40 px-2 py-1 text-xs"
                >
                  <span className="truncate">
                    <strong className="font-medium">{item.name}</strong> · {item.hostPattern}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove portal"
                    onClick={() => removeCustomPortal(item.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2Icon className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="space-y-2.5 rounded-lg border border-border/60 bg-card/40 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <ShieldBanIcon className="size-3.5" />
            Ignored / Blocked Domains
          </h4>
          <p className="text-xs text-muted-foreground">
            Detection will never run on these domains (e.g. banking or internal admin tools).
          </p>
          <div className="flex gap-1.5">
            <Input
              value={newBlockedDomain}
              onChange={(e) => setNewBlockedDomain(e.target.value)}
              placeholder="bank.example.com"
              className="h-8 flex-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 px-2"
              onClick={addBlockedDomain}
            >
              <PlusIcon className="size-3.5" />
            </Button>
          </div>
          {settings.blockedDomains.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {settings.blockedDomains.map((domain) => (
                <Badge key={domain} variant="secondary" className="gap-1 text-xs">
                  {domain}
                  <button
                    type="button"
                    aria-label={`Remove ${domain}`}
                    onClick={() => removeBlockedDomain(domain)}
                    className="ml-0.5 hover:text-destructive"
                  >
                    ×
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}
        </section>
      </div>

      {/* Configurable Confidence Scoring Weights */}
      <section className="space-y-2.5 rounded-lg border border-border/60 bg-card/40 p-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <SlidersHorizontalIcon className="size-3.5" />
              Confidence Scoring Weights
            </h4>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Fine-tune how strongly each signal contributes to automatic submission tracking.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            onClick={() => void applyPatch({ weights: { ...DEFAULT_CONFIDENCE_WEIGHTS } })}
          >
            <RotateCcwIcon className="mr-1 size-3" />
            Reset defaults
          </Button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {WEIGHT_LABELS.map(({ key, label, hint }) => (
            <div key={key} className="space-y-1 rounded border border-border/40 bg-background/60 p-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">{label}</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                  +{settings.weights[key]}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={settings.weights[key]}
                onChange={(e) =>
                  void applyPatch({
                    weights: { ...settings.weights, [key]: Number(e.target.value) },
                  })
                }
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
              <p className="text-xs text-muted-foreground">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Gmail OAuth & Email Sync */}
      <EmailAccountsSection />
    </div>
  )
}

function SettingToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}
