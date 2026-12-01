import { ArrowLeftIcon, MenuIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Link, useRouter } from '@/app/router'
import { AdminNav } from '@/features/admin-console/AdminNav'
import { AdminStepUpButton } from '@/features/admin-console/AdminStepUp'
import { AccountAvatar } from '@/features/backend/components/AccountAvatar'
import { BackendProfileButton } from '@/features/backend/components/BackendProfileButton'
import { useAuth } from '@/features/backend/hooks'
import { BrandLogo } from '@/shared/components/BrandLogo'
import { Button } from '@/shared/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/shared/components/ui/sheet'

export function AdminShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { path } = useRouter()
  const { account } = useAuth()
  const [navSheetForPath, setNavSheetForPath] = useState<string | null>(null)
  const mobileOpen = navSheetForPath === path

  return (
    <div className="@container flex h-full min-h-0 flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur-md @[640px]:px-6">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 @[640px]:hidden"
          aria-label={t('admin.openNav')}
          onClick={() => setNavSheetForPath(path)}
        >
          <MenuIcon className="size-5" />
        </Button>
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t('admin.backHome')}
        >
          <ArrowLeftIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <BrandLogo size={28} />
          <span className="truncate text-sm font-semibold tracking-tight">{t('admin.title')}</span>
        </Link>
        <div className="flex-1" />
        <AdminStepUpButton />
        {account ? <BackendProfileButton account={account} /> : null}
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-6 overflow-hidden px-3 py-4 @[640px]:px-6 @[640px]:py-6">
        <aside className="hidden shrink-0 @[640px]:flex @[640px]:w-14 @[960px]:w-64">
          <div className="flex h-full min-h-0 w-full flex-col gap-3">
            <div className="hidden min-h-0 flex-1 @[960px]:block">
              <AdminNav path={path} />
            </div>
            <div className="hidden min-h-0 flex-1 @[640px]:block @[960px]:hidden">
              <AdminNav path={path} compact />
            </div>
            {account ? (
              <div className="hidden items-center gap-2 rounded-xl border bg-card p-2 shadow-xs @[960px]:flex">
                <AccountAvatar account={account} size="sm" showUnverified />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{account.displayName || account.email}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{account.email}</p>
                </div>
              </div>
            ) : null}
          </div>
        </aside>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={(open) => setNavSheetForPath(open ? path : null)}>
        <SheetContent side="left" className="w-[min(20rem,100%)] p-4">
          <SheetHeader>
            <SheetTitle>{t('admin.nav.label')}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 overflow-y-auto">
            <AdminNav path={path} onNavigate={() => setNavSheetForPath(null)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
