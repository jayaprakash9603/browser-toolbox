import type { LucideIcon } from 'lucide-react'
import {
  BellIcon,
  BriefcaseIcon,
  FileTextIcon,
  Link2Icon,
  MailIcon,
  PaletteIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  UserCogIcon,
  UserIcon,
  UserRoundIcon,
  WrenchIcon,
} from 'lucide-react'

export type WorkspaceNavId =
  | 'overview'
  | 'personal'
  | 'professional'
  | 'resume'
  | 'preferences'
  | 'connected'
  | 'email'
  | 'security'
  | 'notifications'
  | 'appearance'
  | 'management'
  | 'toolbox'

export type WorkspaceNavItem = {
  id: WorkspaceNavId
  route: string
  labelKey: string
  icon: LucideIcon
}

export type WorkspaceNavGroup = {
  id: string
  items: WorkspaceNavItem[]
}

export const WORKSPACE_NAV_GROUPS: WorkspaceNavGroup[] = [
  {
    id: 'profile',
    items: [
      { id: 'overview', route: '/account', labelKey: 'workspace.nav.overview', icon: UserRoundIcon },
      { id: 'personal', route: '/account/personal', labelKey: 'workspace.nav.personal', icon: UserIcon },
      {
        id: 'professional',
        route: '/account/professional',
        labelKey: 'workspace.nav.professional',
        icon: BriefcaseIcon,
      },
      { id: 'resume', route: '/account/resume', labelKey: 'workspace.nav.resume', icon: FileTextIcon },
      {
        id: 'preferences',
        route: '/account/preferences',
        labelKey: 'workspace.nav.preferences',
        icon: SlidersHorizontalIcon,
      },
    ],
  },
  {
    id: 'connections',
    items: [
      {
        id: 'connected',
        route: '/account/connected',
        labelKey: 'workspace.nav.connected',
        icon: Link2Icon,
      },
      { id: 'email', route: '/account/email', labelKey: 'workspace.nav.email', icon: MailIcon },
    ],
  },
  {
    id: 'workspace',
    items: [
      { id: 'security', route: '/account/security', labelKey: 'workspace.nav.security', icon: ShieldIcon },
      {
        id: 'notifications',
        route: '/account/notifications',
        labelKey: 'workspace.nav.notifications',
        icon: BellIcon,
      },
      {
        id: 'appearance',
        route: '/account/appearance',
        labelKey: 'workspace.nav.appearance',
        icon: PaletteIcon,
      },
      {
        id: 'management',
        route: '/account/management',
        labelKey: 'workspace.nav.management',
        icon: UserCogIcon,
      },
      { id: 'toolbox', route: '/settings', labelKey: 'workspace.nav.toolbox', icon: WrenchIcon },
    ],
  },
]

export const WORKSPACE_NAV_ITEMS = WORKSPACE_NAV_GROUPS.flatMap((group) => group.items)

export function isAccountWorkspacePath(path: string): boolean {
  return path === '/account' || path.startsWith('/account/') || path.startsWith('/settings')
}

export function isAuthChromePath(path: string): boolean {
  return path.startsWith('/auth/')
}

export function workspaceNavIdForPath(path: string): WorkspaceNavId {
  if (path === '/settings#appearance') return 'appearance'
  if (path === '/settings' || path.startsWith('/settings/')) return 'toolbox'
  const match = WORKSPACE_NAV_ITEMS.find((item) => item.route !== '/account' && path === item.route)
  if (match) return match.id
  return 'overview'
}

export function isWorkspaceNavActive(path: string, item: WorkspaceNavItem): boolean {
  if (item.id === 'toolbox') return path === '/settings' || path.startsWith('/settings/')
  if (item.route === '/account') return path === '/account'
  return path === item.route
}
