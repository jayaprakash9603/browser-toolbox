import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BackendConnectionIndicator } from '@/features/backend/components/BackendConnectionIndicator'
import { BackButton } from '@/shared/components/BackButton'
import { BrandLogo } from '@/shared/components/BrandLogo'

export function AuthFormShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  const { t } = useTranslation()

  return (
    <div className="@container h-full overflow-x-clip overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-5 px-4 py-6 @[480px]:px-6 @[640px]:max-w-2xl">
        <div className="flex items-center gap-3">
          <BackButton />
          <span className="flex items-center gap-2 text-sm font-medium">
            <BrandLogo size={28} />
            {t('app.name')}
          </span>
        </div>

        <div className="@[640px]:grid @[640px]:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] @[640px]:items-start @[640px]:gap-6">
          <aside className="hidden @[640px]:flex flex-col gap-2 pt-2">
            <p className="text-lg font-semibold tracking-tight">{title}</p>
            {subtitle ? <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p> : null}
          </aside>
          <div className="flex flex-col gap-4">
            <BackendConnectionIndicator />
            <div className="rounded-2xl border bg-card p-5 shadow-xs @[480px]:p-6">
              <h1 className="text-lg font-semibold tracking-tight @[640px]:sr-only">{title}</h1>
              {subtitle ? (
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground @[640px]:sr-only">
                  {subtitle}
                </p>
              ) : null}
              <div className={subtitle ? 'mt-5' : 'mt-4'}>{children}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
