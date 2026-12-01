import type { LucideIcon } from 'lucide-react'
import {
  BlocksIcon,
  FlagIcon,
  HeartPulseIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  UsersIcon,
} from 'lucide-react'

export type AdminNavId =
  | 'overview'
  | 'users'
  | 'modules'
  | 'flags'
  | 'runtime'
  | 'health'
  | 'audit'
  | 'permissions'

export type AdminNavItem = {
  id: AdminNavId
  route: string
  labelKey: string
  icon: LucideIcon
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'overview', route: '/admin', labelKey: 'admin.nav.overview', icon: LayoutDashboardIcon },
  { id: 'users', route: '/admin/users', labelKey: 'admin.nav.users', icon: UsersIcon },
  { id: 'modules', route: '/admin/modules', labelKey: 'admin.nav.modules', icon: BlocksIcon },
  { id: 'flags', route: '/admin/flags', labelKey: 'admin.nav.flags', icon: FlagIcon },
  { id: 'runtime', route: '/admin/runtime', labelKey: 'admin.nav.runtime', icon: SlidersHorizontalIcon },
  { id: 'health', route: '/admin/health', labelKey: 'admin.nav.health', icon: HeartPulseIcon },
  { id: 'audit', route: '/admin/audit', labelKey: 'admin.nav.audit', icon: HistoryIcon },
  { id: 'permissions', route: '/admin/permissions', labelKey: 'admin.nav.permissions', icon: ShieldCheckIcon },
]

export function isAdminConsolePath(path: string): boolean {
  return path === '/admin' || path.startsWith('/admin/')
}

export function adminNavIdForPath(path: string): AdminNavId {
  const match = ADMIN_NAV_ITEMS.find(
    (item) => item.route !== '/admin' && (path === item.route || path.startsWith(`${item.route}/`)),
  )
  return match?.id ?? 'overview'
}

export function isAdminNavActive(path: string, item: AdminNavItem): boolean {
  if (item.route === '/admin') return path === '/admin'
  return path === item.route || path.startsWith(`${item.route}/`)
}
