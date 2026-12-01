import { MenuIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AccountWorkspaceNav } from '@/app/pages/account-workspace/AccountWorkspaceNav'
import { useRouter } from '@/app/router'
import { Button } from '@/shared/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'

export function AccountWorkspaceShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { path } = useRouter()
  const [navSheetForPath, setNavSheetForPath] = useState<string | null>(null)
  const mobileOpen = navSheetForPath === path

  return (
    <div className="@container h-full min-h-0 bg-background">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col gap-6 overflow-hidden px-4 py-6 @[960px]:flex-row @[960px]:gap-8 @[960px]:px-8 @[960px]:py-8">
        <div className="flex shrink-0 items-center @[960px]:hidden">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={t('workspace.openNav')}
            onClick={() => setNavSheetForPath(path)}
          >
            <MenuIcon className="size-5" />
          </Button>
        </div>
        <aside className="hidden w-64 shrink-0 @[960px]:flex @[960px]:flex-col">
          <AccountWorkspaceNav path={path} />
        </aside>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={(open) => setNavSheetForPath(open ? path : null)}>
        <SheetContent side="left" className="w-[min(20rem,100%)] p-4">
          <SheetHeader>
            <SheetTitle>{t('workspace.nav.label')}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 overflow-y-auto">
            <AccountWorkspaceNav path={path} onNavigate={() => setNavSheetForPath(null)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
