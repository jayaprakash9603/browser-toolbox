/**
 * Host overlay for the framework snippet builders.
 *
 * The pure builders live in core (src/core/engines/selector-studio/snippetBuilders.ts) so the studio panel can use
 * them without the vendor. This module re-exports them and adds the Playwright builder, which goes through the
 * vendored asLocator (Apache-2.0, Microsoft Corporation, under vendor/letxpath/app/src/playwright/).
 */
import { asLocator } from '@letxpath-upstream/app/src/playwright/locatorGenerators'
import type { LocatorBy, PlaywrightLanguage } from '@/core/engines/selector-studio/letxpathTypes'
import { playwrightSelectorFor } from '@/core/engines/selector-studio/snippetBuilders'

export * from '@/core/engines/selector-studio/snippetBuilders'

/**
 * Locator expression relative to `page`, for example `locator('#user')`. Callers add the `page.` prefix.
 * Same shape as the Playwright rows in LetXPathBundle.
 */
export function playwrightLocator(lang: PlaywrightLanguage, by: LocatorBy, value: string): string {
  return asLocator(lang, playwrightSelectorFor(by, value))
}
