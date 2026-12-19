/**
 * Types for toolbox files that import LetXPath through Vite aliases.
 * Host code is typechecked in tsconfig.letxpath.json. Vendored upstream modules stay untyped here.
 */

// Every @letxpath-upstream/<path> import is `any` for the app config. Only tests import upstream directly.
declare module '@letxpath-upstream/*'

// Host overlay modules: app code imports these, and the real files are typed in tsconfig.letxpath.json.
// Keep these signatures in sync with the overlay files in src/letxpath-host/ (engine, snippets, conversion, ...).
declare module '@letxpath/engine' {
  import type { LetXPathBundle } from '@/core/engines/selector-studio/letxpathTypes'
  export interface LetXPathBundleOptions {
    priority?: readonly string[]
  }
  export function buildLetXPathBundle(
    element: Element,
    options?: LetXPathBundleOptions,
  ): LetXPathBundle | null
}

declare module '@letxpath/conversion' {
  /** Plain XPath to CSS. Returns a message string instead of CSS when the XPath is unsupported. */
  export function xPathToCss(expr: string): string
  export function isValidXPath(expr: string): boolean
}

declare module '@letxpath/playwrightMatch' {
  export interface PlaywrightMatchCount {
    matchCount: number
    error?: string
  }
  export function countPlaywrightMatches(expression: string, doc?: Document): PlaywrightMatchCount
}

declare module '@letxpath/snippets' {
  import type {
    LocatorBy,
    PlaywrightLanguage,
    PomAction,
    PomLanguage,
    PomNames,
    PomTemplates,
  } from '@/core/engines/selector-studio/letxpathTypes'
  export const DEFAULT_POM_TEMPLATES: Record<PomLanguage, PomTemplates>
  export function stringLiteral(value: string): string
  export function seleniumJavaLocator(by: LocatorBy, value: string): string
  export function seleniumCSharpLocator(by: LocatorBy, value: string): string
  export function seleniumPythonLocator(by: LocatorBy, value: string): string
  export function protractorLocator(by: LocatorBy, value: string): string
  export function cypressLocator(by: LocatorBy, value: string): string
  export function playwrightSelectorFor(by: LocatorBy, value: string): string
  export function playwrightLocator(lang: PlaywrightLanguage, by: LocatorBy, value: string): string
  export function pomLocatorDeclaration(language: PomLanguage, by: LocatorBy, value: string): string
  export function compilePomTemplate(template: string, locator: string, names: PomNames): string
  export function pomSnippet(input: {
    language: PomLanguage
    action: PomAction
    by: LocatorBy
    value: string
    names: PomNames
    templates?: Partial<PomTemplates>
  }): string
}
