import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  FileTextIcon,
  MailIcon,
  PencilIcon,
  ShieldIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Link } from '@/app/router'
import { WorkspaceCard } from '@/app/pages/account-workspace/WorkspaceCard'
import { useAccountMe, useAuthSessions } from '@/features/backend/account/api'
import { AccountAvatar } from '@/features/backend/components/AccountAvatar'
import { useAuth } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Badge } from '@/shared/components/ui/badge'
import { useEmailSyncStatus, useDetailedResumes, useFullProfile } from '@/tools/career/job-assistant/api'

function formatWhen(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function CompletionRing({ percent }: { percent: number }) {
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percent / 100) * circumference
  return (
    <div className="relative flex size-24 shrink-0 items-center justify-center">
      <svg className="size-24 -rotate-90" viewBox="0 0 100 100" aria-hidden>
        <circle
          cx="50"
          cy="50"
          r={radius}
          className="fill-none stroke-border"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          className="fill-none stroke-primary"
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-lg font-semibold tabular-nums">{percent}%</span>
    </div>
  )
}

export function ProfileOverviewPage() {
  const { t } = useTranslation()
  const { account, isAuthenticated } = useAuth()
  const me = useAccountMe(isAuthenticated)
  const profile = useFullProfile()
  const resumes = useDetailedResumes()
  const email = useEmailSyncStatus()
  const sessions = useAuthSessions(isAuthenticated)

  if (!account) return null

  const hasResume = (resumes.data ?? []).length > 0
  const hasSkills = (profile.data?.skills ?? []).length > 0
  const hasPrefs = Boolean(
    profile.data?.remote_preference ||
      (typeof profile.data?.extra?.desired_titles === 'string' && profile.data.extra.desired_titles),
  )
  const hasEmail = (email.data?.accounts.length ?? 0) > 0
  const steps = [
    { done: hasResume, label: t('workspace.overview.stepResume'), to: '/account/resume' },
    { done: hasSkills, label: t('workspace.overview.stepSkills'), to: '/account/professional' },
    { done: hasPrefs, label: t('workspace.overview.stepPrefs'), to: '/account/preferences' },
    { done: hasEmail, label: t('workspace.overview.stepEmail'), to: '/account/email' },
  ]
  const complete = steps.filter((step) => step.done).length
  const percent = Math.round((complete / steps.length) * 100)
  const memberSince = formatWhen(me.data?.created_at)
  const primaryResume = resumes.data?.find((item) => item.is_default) ?? resumes.data?.[0]
  const resumeName =
    primaryResume?.source_filename ||
    primaryResume?.active_version?.original_filename ||
    primaryResume?.label ||
    ''

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspaceCard>
        <div className="flex flex-col gap-6 px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <AccountAvatar account={account} size="lg" showUnverified />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-2xl font-semibold tracking-tight">
                  {account.displayName?.trim() || account.email}
                </h1>
                {account.roles[0] ? (
                  <Badge variant="secondary" className="capitalize">
                    {account.roles[0]}
                  </Badge>
                ) : null}
              </div>
              <p className="truncate text-sm text-muted-foreground">{account.email}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('workspace.overview.welcome')}
                {memberSince ? ` • ${t('workspace.overview.memberSince', { date: memberSince })}` : ''}
              </p>
            </div>
          </div>
          <Button asChild className="w-full shrink-0 sm:w-auto">
            <Link to="/account/personal">
              <PencilIcon className="size-4" aria-hidden />
              {t('workspace.overview.editProfile')}
            </Link>
          </Button>
        </div>
      </WorkspaceCard>

      <WorkspaceCard>
        <div className="grid gap-6 px-6 py-6 md:grid-cols-12 md:items-center">
          <div className="flex items-center gap-4 md:col-span-5">
            <CompletionRing percent={percent} />
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                {percent}% {t('workspace.overview.complete')}
              </h2>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 md:col-span-7">
            {steps.map((step) => (
              <Link
                key={step.to}
                to={step.to}
                className="flex min-h-11 items-center justify-between gap-3 rounded-md border px-3.5 py-3.5 text-sm hover:border-primary"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {step.done ? (
                    <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <CircleIcon className="size-4 shrink-0 text-primary" aria-hidden />
                  )}
                  <span className={step.done ? 'text-muted-foreground' : 'font-medium'}>
                    {step.label}
                  </span>
                </span>
                {step.done ? (
                  <span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {t('workspace.overview.done')}
                  </span>
                ) : (
                  <ArrowRightIcon className="size-4 shrink-0 text-primary" aria-hidden />
                )}
              </Link>
            ))}
          </div>
        </div>
      </WorkspaceCard>

      <div className="grid gap-5 sm:grid-cols-3">
        <WorkspaceCard className="transition-colors hover:border-primary">
          <Link to="/account/resume" className="flex flex-col gap-3 p-5">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
              <FileTextIcon className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-base font-semibold">{t('workspace.overview.resume')}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {hasResume
                  ? resumeName || t('workspace.overview.resumeReady')
                  : t('workspace.overview.resumeMissing')}
              </p>
            </div>
          </Link>
        </WorkspaceCard>
        <WorkspaceCard className="transition-colors hover:border-primary">
          <Link to="/account/email" className="flex flex-col gap-3 p-5">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
              <MailIcon className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-base font-semibold">{t('workspace.overview.email')}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {hasEmail ? t('workspace.overview.emailReady') : t('workspace.overview.emailMissing')}
              </p>
            </div>
          </Link>
        </WorkspaceCard>
        <WorkspaceCard className="transition-colors hover:border-primary">
          <Link to="/account/security" className="flex flex-col gap-3 p-5">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
              <ShieldIcon className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-base font-semibold">{t('workspace.overview.security')}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('workspace.overview.sessions', { count: sessions.data?.length ?? 0 })}
              </p>
            </div>
          </Link>
        </WorkspaceCard>
      </div>
    </div>
  )
}
