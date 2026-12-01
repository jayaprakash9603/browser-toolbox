import { CheckCircle2Icon, Loader2Icon, SaveIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'

import { useFullProfile, useUpdateFullProfile } from './api'
import { JaSectionHeader } from './layout/JaSectionHeader'
import { JA_CARD_CLASSES, JA_PANEL_PADDING } from './layout/tokens'

type FormState = {
  full_name: string
  headline: string
  email: string
  phone: string
  location: string
  years_experience: string
  linkedin_url: string
  github_url: string
  portfolio_url: string
  summary: string
  skillsCsv: string
}

const EMPTY_FORM: FormState = {
  full_name: '',
  headline: '',
  email: '',
  phone: '',
  location: '',
  years_experience: '',
  linkedin_url: '',
  github_url: '',
  portfolio_url: '',
  summary: '',
  skillsCsv: '',
}

export function ProfilePanel() {
  const profile = useFullProfile()
  const updateProfile = useUpdateFullProfile()
  const [draft, setDraft] = useState<Partial<FormState>>({})
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)

  const baseForm = useMemo<FormState>(() => {
    const p = profile.data
    if (!p) return EMPTY_FORM
    const extraSummary = typeof p.extra?.summary === 'string' ? p.extra.summary : ''
    return {
      full_name: p.display_name ?? '',
      headline: p.headline ?? '',
      email: p.email ?? '',
      phone: p.phone ?? '',
      location: p.location ?? '',
      years_experience:
        typeof p.years_experience === 'number' ? String(p.years_experience) : '',
      linkedin_url: p.linkedin_url ?? '',
      github_url: p.github_url ?? '',
      portfolio_url: p.portfolio_url ?? '',
      summary: extraSummary,
      skillsCsv: (p.skills ?? []).map((s) => s.name).join(', '),
    }
  }, [profile.data])

  const form: FormState = { ...baseForm, ...draft }

  if (profile.isLoading) return <AppLoadingSkeleton variant="tool" label="Profile" />

  const setField = (key: keyof FormState, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value }))

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    setSavedNotice(null)
    setErrorNotice(null)
    try {
      const yearsNum = form.years_experience.trim() ? Number(form.years_experience) : null
      const skills = form.skillsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name }))
      await updateProfile.mutateAsync({
        display_name: form.full_name.trim() || null,
        headline: form.headline.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        location: form.location.trim() || null,
        years_experience:
          yearsNum !== null && !Number.isNaN(yearsNum) ? Math.round(yearsNum) : null,
        linkedin_url: form.linkedin_url.trim() || null,
        github_url: form.github_url.trim() || null,
        portfolio_url: form.portfolio_url.trim() || null,
        extra: { ...(profile.data?.extra ?? {}), summary: form.summary.trim() || null },
        skills,
      })
      setDraft({})
      setSavedNotice('Profile saved')
      window.setTimeout(() => setSavedNotice(null), 3000)
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save profile')
    }
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className={`mx-auto w-full max-w-[1100px] space-y-4 ${JA_PANEL_PADDING}`}>
      <div className={`${JA_CARD_CLASSES} space-y-4 p-4 md:p-6`}>
      <JaSectionHeader
        title="Candidate profile"
        description="Used for job discovery defaults, resume matching, and form autofill."
        actions={
          <>
            {savedNotice ? (
              <span
                role="status"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
              >
                <CheckCircle2Icon className="size-3.5" aria-hidden />
                {savedNotice}
              </span>
            ) : null}
            <Button type="submit" size="sm" disabled={updateProfile.isPending} className="gap-1.5">
              {updateProfile.isPending ? (
                <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <SaveIcon className="size-3.5" aria-hidden />
              )}
              Save profile
            </Button>
          </>
        }
      />

      {errorNotice ? (
        <p className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
          {errorNotice}
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="prof-name" className="text-xs">Full Name</Label>
          <Input
            id="prof-name"
            value={form.full_name}
            onChange={(e) => setField('full_name', e.target.value)}
            placeholder="Alex Rivera"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-headline" className="text-xs">Current / Target Headline</Label>
          <Input
            id="prof-headline"
            value={form.headline}
            onChange={(e) => setField('headline', e.target.value)}
            placeholder="Senior Backend Engineer"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-email" className="text-xs">Email</Label>
          <Input
            id="prof-email"
            type="email"
            value={form.email}
            onChange={(e) => setField('email', e.target.value)}
            placeholder="alex@example.com"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-phone" className="text-xs">Phone</Label>
          <Input
            id="prof-phone"
            value={form.phone}
            onChange={(e) => setField('phone', e.target.value)}
            placeholder="+1 555-0100"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-location" className="text-xs">Location</Label>
          <Input
            id="prof-location"
            value={form.location}
            onChange={(e) => setField('location', e.target.value)}
            placeholder="Bengaluru / Remote"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-years" className="text-xs">Years of Experience</Label>
          <Input
            id="prof-years"
            type="number"
            min={0}
            max={60}
            step="0.5"
            value={form.years_experience}
            onChange={(e) => setField('years_experience', e.target.value)}
            placeholder="5"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-linkedin" className="text-xs">LinkedIn URL</Label>
          <Input
            id="prof-linkedin"
            value={form.linkedin_url}
            onChange={(e) => setField('linkedin_url', e.target.value)}
            placeholder="https://linkedin.com/in/..."
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="prof-github" className="text-xs">GitHub / Portfolio</Label>
          <Input
            id="prof-github"
            value={form.github_url}
            onChange={(e) => setField('github_url', e.target.value)}
            placeholder="https://github.com/..."
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="prof-skills" className="text-xs">Core Skills (comma-separated)</Label>
        <Input
          id="prof-skills"
          value={form.skillsCsv}
          onChange={(e) => setField('skillsCsv', e.target.value)}
          placeholder="Python, FastAPI, PostgreSQL, React, Docker, AWS"
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="prof-summary" className="text-xs">Professional Summary</Label>
        <Textarea
          id="prof-summary"
          rows={3}
          value={form.summary}
          onChange={(e) => setField('summary', e.target.value)}
          placeholder="Concise overview of your career impact and core domains…"
        />
      </div>
      </div>
    </form>
  )
}
