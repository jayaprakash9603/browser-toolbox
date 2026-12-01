import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { WorkspaceCard, WorkspacePageHeader } from '@/app/pages/account-workspace/WorkspaceCard'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Switch } from '@/shared/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { useFullProfile, useUpdateFullProfile } from '@/tools/career/job-assistant/api'

const WORKPLACE = ['remote_hybrid', 'remote', 'hybrid', 'onsite'] as const

export function JobPreferencesPage() {
  const { t } = useTranslation()
  const profile = useFullProfile()
  const updateProfile = useUpdateFullProfile()
  const extra = profile.data?.extra ?? {}
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [relocate, setRelocate] = useState<boolean | null>(null)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const read = (key: string, fallback = '') =>
    draft[key] ?? (typeof extra[key] === 'string' ? extra[key] : fallback)

  const workplace =
    draft.workplace_model ??
    (typeof extra.workplace_model === 'string'
      ? extra.workplace_model
      : profile.data?.remote_preference || 'remote_hybrid')

  const notice =
    draft.notice_period_days ??
    (profile.data?.notice_period_days != null ? String(profile.data.notice_period_days) : '')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSaved(false)
    setError(null)
    try {
      const noticeDays = notice.trim() ? Number(notice) : null
      await updateProfile.mutateAsync({
        remote_preference: workplace,
        notice_period_days:
          noticeDays !== null && !Number.isNaN(noticeDays) ? noticeDays : null,
        willing_to_relocate: relocate ?? profile.data?.willing_to_relocate ?? false,
        extra: {
          ...extra,
          desired_titles: read('desired_titles'),
          preferred_industries: read('preferred_industries'),
          preferred_locations: read('preferred_locations'),
          workplace_model: workplace,
          salary_min: read('salary_min'),
          salary_max: read('salary_max'),
          employment_type: read('employment_type'),
          preferred_companies: read('preferred_companies'),
          excluded_companies: read('excluded_companies'),
        },
      })
      setSaved(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('workspace.saveFailed'))
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.preferences.title')}
        description={t('workspace.preferences.description')}
      />
      <WorkspaceCard>
        <form onSubmit={(event) => void save(event)} className="grid gap-4 px-5 py-5 sm:grid-cols-2">
          {(
            [
              ['desired_titles', t('workspace.preferences.titles')],
              ['preferred_industries', t('workspace.preferences.industries')],
              ['preferred_locations', t('workspace.preferences.locations')],
              ['salary_min', t('workspace.preferences.salaryMin')],
              ['salary_max', t('workspace.preferences.salaryMax')],
              ['employment_type', t('workspace.preferences.employment')],
              ['preferred_companies', t('workspace.preferences.preferredCompanies')],
              ['excluded_companies', t('workspace.preferences.excludedCompanies')],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex flex-col gap-2">
              <Label htmlFor={`pref-${key}`}>{label}</Label>
              <Input
                id={`pref-${key}`}
                value={read(key)}
                onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
              />
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <Label>{t('workspace.preferences.workplace')}</Label>
            <Select
              value={workplace}
              onValueChange={(value) => setDraft((prev) => ({ ...prev, workplace_model: value }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WORKPLACE.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`workspace.preferences.workplace.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="pref-notice">{t('workspace.preferences.notice')}</Label>
            <Input
              id="pref-notice"
              type="number"
              min={0}
              max={365}
              value={notice}
              onChange={(event) => setDraft((prev) => ({ ...prev, notice_period_days: event.target.value }))}
            />
          </div>
          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <Label htmlFor="pref-relocate">{t('workspace.preferences.relocate')}</Label>
            <Switch
              id="pref-relocate"
              checked={relocate ?? profile.data?.willing_to_relocate ?? false}
              onCheckedChange={setRelocate}
            />
          </div>
          {error ? <p className="text-sm text-destructive sm:col-span-2">{error}</p> : null}
          {saved ? (
            <p className="text-xs text-emerald-700 sm:col-span-2 dark:text-emerald-300">{t('account.saved')}</p>
          ) : null}
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" disabled={updateProfile.isPending}>
              {updateProfile.isPending ? t('account.saving') : t('workspace.preferences.save')}
            </Button>
          </div>
        </form>
      </WorkspaceCard>
    </div>
  )
}
