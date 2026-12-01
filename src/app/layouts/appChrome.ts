import { isAuthChromePath } from '@/app/pages/account-workspace/nav'
import { LEGACY_TOOL_ROUTES } from '@/app/legacyToolRoutes'
import { toolRegistry } from '@/core/registry'
import { isAdminConsolePath } from '@/features/admin-console/nav'

/** Home, settings, and category lists keep the app header; tool routes can hide it. */
export function isToolAppRoute(path: string): boolean {
  return Boolean(LEGACY_TOOL_ROUTES[path]) || toolRegistry.getAll().some((tool) => tool.route === path)
}

export function shouldShowAppShellHeader(
  path: string,
  {
    chromeless,
    showToolAppHeader,
  }: {
    chromeless: boolean
    showToolAppHeader: boolean
  },
): boolean {
  if (chromeless) return false
  if (isAuthChromePath(path) || isAdminConsolePath(path)) return false
  if (isToolAppRoute(path) && !showToolAppHeader) return false
  return true
}
