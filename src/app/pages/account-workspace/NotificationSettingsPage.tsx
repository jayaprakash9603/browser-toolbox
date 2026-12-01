import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { WorkspaceCard, WorkspacePageHeader } from '@/app/pages/account-workspace/WorkspaceCard'
import { useBackend, useAuth } from '@/features/backend/hooks'
import { Switch } from '@/shared/components/ui/switch'
import { sendMessage } from '@/core/messaging'
import type { DetectionSettings } from '@/core/jobDetection'

const ROWS = [
  'job_application_updates',
  'interview_reminders',
  'assessment_deadlines',
  'recruiter_emails',
  'job_discovery',
  'ai_recommendations',
  'weekly_summary',
  'product_announcements',
] as const

type Channel = { email: boolean; in_app: boolean; browser: boolean }
type Prefs = Record<(typeof ROWS)[number], Channel>

const DEFAULT_CHANNEL: Channel = { email: true, in_app: true, browser: false }

function defaultPrefs(): Prefs {
  return Object.fromEntries(ROWS.map((key) => [key, { ...DEFAULT_CHANNEL }])) as Prefs
}

export function NotificationSettingsPage() {
  const { t } = useTranslation()
  const { request } = useBackend()
  const { isAuthenticated } = useAuth()
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs())
  const [desktop, setDesktop] = useState(true)

  useEffect(() => {
    if (!isAuthenticated) return
    void request({ path: '/api/v1/settings/me' }).then((result) => {
      if (!result) return
      const body = JSON.parse(result.body) as { values?: { notifications?: Record<string, unknown> } }
      const stored = body.values?.notifications ?? {}
      setPrefs((current) => {
        const next = { ...current }
        for (const key of ROWS) {
          const value = stored[key]
          if (value && typeof value === 'object') {
            next[key] = { ...DEFAULT_CHANNEL, ...(value as Channel) }
          }
        }
        return next
      })
    })
    void sendMessage<DetectionSettings>({ type: 'JOB_DETECTOR_GET_SETTINGS' }).then((res) => {
      if (res) setDesktop(res.desktopNotifications)
    })
  }, [isAuthenticated, request])

  const patch = async (key: (typeof ROWS)[number], channel: keyof Channel, value: boolean) => {
    const next = { ...prefs, [key]: { ...prefs[key], [channel]: value } }
    setPrefs(next)
    await request({
      path: '/api/v1/settings/me',
      method: 'PATCH',
      json: { notifications: { [key]: next[key] } },
    })
  }

  const patchDesktop = async (value: boolean) => {
    setDesktop(value)
    await sendMessage({
      type: 'JOB_DETECTOR_UPDATE_SETTINGS',
      patch: { desktopNotifications: value } satisfies Partial<DetectionSettings>,
    })
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-8">
      <WorkspacePageHeader
        title={t('workspace.notificationsPage.title')}
        description={t('workspace.notificationsPage.description')}
      />
      <WorkspaceCard>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-5 py-3 font-medium">{t('workspace.notificationsPage.type')}</th>
                <th className="px-3 py-3 font-medium">{t('workspace.notificationsPage.email')}</th>
                <th className="px-3 py-3 font-medium">{t('workspace.notificationsPage.inApp')}</th>
                <th className="px-3 py-3 font-medium">{t('workspace.notificationsPage.browser')}</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((key) => (
                <tr key={key} className="border-b last:border-0">
                  <td className="px-5 py-4">
                    <p className="font-medium">{t(`workspace.notificationsPage.row.${key}`)}</p>
                  </td>
                  {(['email', 'in_app', 'browser'] as const).map((channel) => (
                    <td key={channel} className="px-3 py-4">
                      <Switch
                        checked={prefs[key][channel]}
                        onCheckedChange={(checked) => void patch(key, channel, checked)}
                        aria-label={`${t(`workspace.notificationsPage.row.${key}`)} ${channel}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WorkspaceCard>
      <WorkspaceCard>
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div>
            <p className="text-sm font-semibold">{t('workspace.notificationsPage.desktop')}</p>
            <p className="text-sm text-muted-foreground">{t('workspace.notificationsPage.desktopHint')}</p>
          </div>
          <Switch checked={desktop} onCheckedChange={(checked) => void patchDesktop(checked)} />
        </div>
      </WorkspaceCard>
    </div>
  )
}
