import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BackendConnectionIndicator } from '@/features/backend/components/BackendConnectionIndicator'
import { BackButton } from '@/shared/components/BackButton'
import { BrandLogo } from '@/shared/components/BrandLogo'

export function AuthFormShell({
  title,
  subtitle,
  children,
  brandTitle,
  brandBody,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  brandTitle?: string
  brandBody?: string
}) {
  const { t } = useTranslation()

  return (
    <div className="@container h-full overflow-x-clip overflow-y-auto bg-background">
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col @[640px]:grid @[640px]:grid-cols-2">
        <aside className="hidden flex-col justify-between bg-primary px-8 py-10 text-primary-foreground @[640px]:flex">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-primary-foreground/10 p-1.5">
              <BrandLogo size={32} />
            </span>
            <span className="text-sm font-semibold">{t('app.name')}</span>
          </div>
          <div className="max-w-sm space-y-3">
            <p className="text-3xl font-semibold tracking-tight">
              {brandTitle ?? t('auth.brandTitle')}
            </p>
            <p className="text-sm leading-relaxed text-primary-foreground/80">
              {brandBody ?? t('auth.brandBody')}
            </p>
          </div>
          <p className="text-xs text-primary-foreground/60">{t('auth.brandFooter')}</p>
        </aside>

        <div className="flex min-h-full flex-col justify-center gap-5 px-4 py-8 @[480px]:px-8">
          <div className="flex items-center gap-3 @[640px]:hidden">
            <BackButton />
            <span className="flex items-center gap-2 text-sm font-medium">
              <BrandLogo size={28} />
              {t('app.name')}
            </span>
          </div>
          <div className="hidden @[640px]:block">
            <BackButton />
          </div>
          <div className="mx-auto w-full max-w-md">
            <BackendConnectionIndicator />
            <div className="rounded-2xl border bg-card p-5 shadow-xs @[480px]:p-6">
              <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
              {subtitle ? (
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
              ) : null}
              <div className={subtitle ? 'mt-5' : 'mt-4'}>{children}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
