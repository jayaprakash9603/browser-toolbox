import { useTranslation } from 'react-i18next'

import { Link } from '@/app/router'
import {
  ADMIN_NAV_ITEMS,
  isAdminNavActive,
  type AdminNavItem,
} from '@/features/admin-console/nav'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip'
import { cn } from '@/shared/utils/cn'

function NavLink({
  item,
  path,
  compact,
  onNavigate,
}: {
  item: AdminNavItem
  path: string
  compact: boolean
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const active = isAdminNavActive(path, item)
  const label = t(item.labelKey)
  const Icon = item.icon
  const link = (
    <Link
      to={item.route}
      aria-current={active ? 'page' : undefined}
      aria-label={compact ? label : undefined}
      onClick={onNavigate}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        compact ? 'size-11 justify-center px-0' : 'w-full',
        active
          ? 'bg-primary text-primary-foreground'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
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

export function AdminNav({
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
      aria-label={t('admin.nav.label')}
      className={cn(
        'flex h-full flex-col gap-1 rounded-xl border bg-card p-2 shadow-xs',
        compact ? 'items-center' : 'w-full',
      )}
    >
      <ul className="flex flex-col gap-1">
        {ADMIN_NAV_ITEMS.map((item) => (
          <li key={item.id}>
            <NavLink item={item} path={path} compact={compact} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </nav>
  )
}
