import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { WorkspaceCard, WorkspacePageHeader } from '@/app/pages/account-workspace/WorkspaceCard'
import { formatBackendError } from '@/core/backend/problem'
import {
  accountSnapshotFromMe,
  deleteAccountAvatar,
  patchAccountMe,
  uploadAccountAvatar,
  useAccountMe,
} from '@/features/backend/account/api'
import { AuthErrorAlert } from '@/features/backend/auth/AuthErrorAlert'
import { AccountAvatar } from '@/features/backend/components/AccountAvatar'
import { useAuth, useBackend } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'
import { useFullProfile, useUpdateFullProfile } from '@/tools/career/job-assistant/api'

export function PersonalInformationPage() {
  const { t } = useTranslation()
  const { request } = useBackend()
  const { account, syncAccount, isAuthenticated } = useAuth()
  const me = useAccountMe(isAuthenticated)
  const profile = useFullProfile()
  const updateProfile = useUpdateFullProfile()
  const fileRef = useRef<HTMLInputElement>(null)

  const [displayName, setDisplayName] = useState<string | null>(null)
  const [firstName, setFirstName] = useState<string | null>(null)
  const [lastName, setLastName] = useState<string | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [location, setLocation] = useState<string | null>(null)
  const [intro, setIntro] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<ReturnType<typeof formatBackendError> | null>(null)

  if (!account) return null

  const extra = profile.data?.extra ?? {}
  const nameValue = displayName ?? me.data?.display_name ?? account.displayName ?? ''
  const firstValue =
    firstName ?? (typeof extra.first_name === 'string' ? extra.first_name : '')
  const lastValue = lastName ?? (typeof extra.last_name === 'string' ? extra.last_name : '')
  const phoneValue = phone ?? profile.data?.phone ?? ''
  const locationValue = location ?? profile.data?.location ?? ''
  const introValue = intro ?? (typeof extra.introduction === 'string' ? extra.introduction : '')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const next = await patchAccountMe(request, nameValue.trim() || null)
      await syncAccount(accountSnapshotFromMe(next))
      await updateProfile.mutateAsync({
        phone: phoneValue.trim() || null,
        location: locationValue.trim() || null,
        extra: {
          ...extra,
          first_name: firstValue.trim() || null,
          last_name: lastValue.trim() || null,
          introduction: introValue.trim() || null,
        },
      })
      setSaved(true)
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setBusy(false)
    }
  }

  const onPhoto = async (file: File | undefined) => {
    if (!file) return
    setPhotoBusy(true)
    setError(null)
    try {
      const next = await uploadAccountAvatar(request, file)
      await syncAccount(accountSnapshotFromMe(next))
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setPhotoBusy(false)
    }
  }

  const removePhoto = async () => {
    setPhotoBusy(true)
    setError(null)
    try {
      const next = await deleteAccountAvatar(request)
      await syncAccount(accountSnapshotFromMe(next))
    } catch (caught) {
      setError(formatBackendError(caught))
    } finally {
      setPhotoBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.personal.title')}
        description={t('workspace.personal.description')}
      />
      <WorkspaceCard>
        <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center">
          <AccountAvatar account={account} size="lg" showUnverified />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{t('workspace.personal.photo')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('workspace.personal.photoHint')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => void onPhoto(event.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={photoBusy}
                onClick={() => fileRef.current?.click()}
              >
                {t('workspace.personal.uploadPhoto')}
              </Button>
              {account.avatarUploaded ? (
                <Button type="button" variant="ghost" size="sm" disabled={photoBusy} onClick={() => void removePhoto()}>
                  {t('workspace.personal.removePhoto')}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </WorkspaceCard>

      <WorkspaceCard>
        <form onSubmit={(event) => void save(event)} className="flex flex-col gap-4 px-5 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="personal-first-name">{t('workspace.personal.firstName')}</Label>
              <Input
                id="personal-first-name"
                autoComplete="given-name"
                value={firstValue}
                onChange={(event) => setFirstName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="personal-last-name">{t('workspace.personal.lastName')}</Label>
              <Input
                id="personal-last-name"
                autoComplete="family-name"
                value={lastValue}
                onChange={(event) => setLastName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="personal-display-name">{t('account.displayName')}</Label>
              <Input
                id="personal-display-name"
                autoComplete="name"
                value={nameValue}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={120}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="personal-email">{t('account.email')}</Label>
              <Input id="personal-email" value={account.email} readOnly />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="personal-phone">{t('workspace.personal.phone')}</Label>
              <Input
                id="personal-phone"
                value={phoneValue}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="personal-location">{t('workspace.personal.location')}</Label>
              <Input
                id="personal-location"
                value={locationValue}
                onChange={(event) => setLocation(event.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="personal-intro">{t('workspace.personal.intro')}</Label>
            <Textarea
              id="personal-intro"
              rows={4}
              value={introValue}
              onChange={(event) => setIntro(event.target.value)}
            />
          </div>
          {error ? <AuthErrorAlert problem={error} /> : null}
          {saved ? <p className="text-xs text-emerald-700 dark:text-emerald-300">{t('account.saved')}</p> : null}
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              {busy ? t('account.saving') : t('workspace.saveChanges')}
            </Button>
          </div>
        </form>
      </WorkspaceCard>
    </div>
  )
}
