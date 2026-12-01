import { useTranslation } from 'react-i18next'

import { Link } from '@/app/router'
import {
  WORKSPACE_NAV_GROUPS,
  isWorkspaceNavActive,
  type WorkspaceNavItem,
} from '@/app/pages/account-workspace/nav'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip'
import { cn } from '@/shared/utils/cn'

function NavLink({
  item,
  path,
  compact,
  onNavigate,
}: {
  item: WorkspaceNavItem
  path: string
  compact: boolean
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const active = isWorkspaceNavActive(path, item)
  const label = t(item.labelKey)
  const Icon = item.icon
  const link = (
    <Link
      to={item.route}
      aria-current={active ? 'page' : undefined}
      aria-label={compact ? label : undefined}
      onClick={onNavigate}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        compact ? 'size-11 justify-center px-0' : 'w-full',
        active
          ? 'bg-primary font-medium text-primary-foreground'
          : 'font-normal text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden />
      {compact ? null : <span className="truncate">{label}</span>}
    </Link>
  )

  if (!compact) return link
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

export function AccountWorkspaceNav({
  path,
  compact = false,
  onNavigate,
}: {
  path: string
  compact?: boolean
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  return (
    <nav
      aria-label={t('workspace.nav.label')}
      className={cn(
        'flex flex-col gap-1 rounded-lg border bg-card p-2 shadow-sm',
        compact ? 'items-center' : 'w-full',
      )}
    >
      {WORKSPACE_NAV_GROUPS.map((group, index) => (
        <div key={group.id} className={cn(index > 0 && 'mt-1 border-t border-border pt-1')}>
          <ul className="flex flex-col gap-1">
            {group.items.map((item) => (
              <li key={item.id}>
                <NavLink item={item} path={path} compact={compact} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}
