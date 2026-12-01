import { describe, expect, it } from 'vitest'

import { isToolAppRoute, shouldShowAppShellHeader } from '@/app/layouts/appChrome'
import { registerModules } from '@/modules'
import { toolRegistry } from '@/core/registry'

registerModules()

describe('app chrome on tool routes', () => {
  const analyzer = toolRegistry.get('text.analyzer')!

  it('treats registry and legacy tool paths as tool pages', () => {
    expect(isToolAppRoute(analyzer.route)).toBe(true)
    expect(isToolAppRoute('/tools/text/word-counter')).toBe(true)
    expect(isToolAppRoute('/')).toBe(false)
    expect(isToolAppRoute('/settings')).toBe(false)
    expect(isToolAppRoute('/categories/develop-qa')).toBe(false)
    expect(isToolAppRoute('/tools')).toBe(false)
  })

  it('hides the app header on tools until the setting is on', () => {
    expect(
      shouldShowAppShellHeader(analyzer.route, { chromeless: false, showToolAppHeader: false }),
    ).toBe(false)
    expect(
      shouldShowAppShellHeader(analyzer.route, { chromeless: false, showToolAppHeader: true }),
    ).toBe(true)
    expect(shouldShowAppShellHeader('/', { chromeless: false, showToolAppHeader: false })).toBe(true)
    expect(shouldShowAppShellHeader('/settings', { chromeless: false, showToolAppHeader: false })).toBe(
      true,
    )
    expect(shouldShowAppShellHeader('/account', { chromeless: false, showToolAppHeader: false })).toBe(
      true,
    )
    expect(
      shouldShowAppShellHeader('/account/personal', { chromeless: false, showToolAppHeader: false }),
    ).toBe(true)
    expect(shouldShowAppShellHeader('/auth/login', { chromeless: false, showToolAppHeader: false })).toBe(
      false,
    )
    expect(shouldShowAppShellHeader('/admin', { chromeless: false, showToolAppHeader: true })).toBe(false)
    expect(shouldShowAppShellHeader('/admin/users', { chromeless: false, showToolAppHeader: true })).toBe(
      false,
    )
    expect(
      shouldShowAppShellHeader(analyzer.route, { chromeless: true, showToolAppHeader: true }),
    ).toBe(false)
  })
})
