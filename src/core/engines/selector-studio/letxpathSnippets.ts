/**
 * Framework snippets that come from LetXPath: Playwright in four languages, Cypress, Selenium Java and C#,
 * Protractor, and page objects. Built from the bundle and the default pick, so this needs no DOM.
 */
import { isLetXPathPriorityPick } from './letxpathMerge'
import type { LetXPathBundle, PomAction, PomLanguage, PomNames, PomTemplates } from './letxpathTypes'
import { pomSnippet, protractorLocator, seleniumCSharpLocator, seleniumJavaLocator } from './snippetBuilders'
import type { FrameworkSnippet, SelectorCandidate, SelectorKind, SelectorSnapshot } from './types'

export interface SnippetOptions {
  /** Custom page-object templates per language. Blank or missing actions fall back to the defaults. */
  pomTemplates?: Partial<Record<PomLanguage, Partial<PomTemplates>>>
}

/** Playwright and Cypress rows per language. Upstream sorts rows by priority, so the first ones are the best. */
const ROW_LIMIT = 2

const PLAYWRIGHT_LANGUAGES = [
  { cell: 2, language: 'typescript', name: 'JavaScript' },
  { cell: 3, language: 'python', name: 'Python' },
  { cell: 4, language: 'java', name: 'Java' },
  { cell: 5, language: 'csharp', name: 'C#' },
] as const

const POM_LANGUAGES: { language: PomLanguage; name: string; lang: FrameworkSnippet['language'] }[] = [
  { language: 'jscs', name: 'Protractor (JS)', lang: 'javascript' },
  { language: 'javacs', name: 'Selenium Java', lang: 'java' },
]

const JAVA_API: Record<SelectorKind, string> = { css: 'By.cssSelector', xpath: 'By.xpath' }
const CSHARP_API: Record<SelectorKind, string> = { css: 'By.CssSelector', xpath: 'By.XPath' }
const KIND_LABEL: Record<SelectorKind, string> = { css: 'CSS', xpath: 'XPath' }

/** Method or function name at the start of a locator call: `getByRole` from `getByRole('button')`. */
function apiOf(call: string): string {
  return /^[A-Za-z_][\w.]*/.exec(call)?.[0] ?? call
}

function playwrightSnippets(bundle: LetXPathBundle): FrameworkSnippet[] {
  const out: FrameworkSnippet[] = []
  for (const row of bundle.playwright.slice(0, ROW_LIMIT)) {
    for (const { cell, language, name } of PLAYWRIGHT_LANGUAGES) {
      const call = row[cell]
      if (!call) continue
      out.push({
        framework: 'playwright',
        label: `Playwright · ${name} · ${row[1]}`,
        language,
        api: apiOf(call),
        locator: call,
        // Rows are relative to `page` (no prefix), as upstream stores them.
        code: `page.${call}`,
      })
    }
  }
  return out
}

function cypressSnippets(bundle: LetXPathBundle): FrameworkSnippet[] {
  return bundle.cypress.slice(0, ROW_LIMIT).map(([, label, call]): FrameworkSnippet => ({
    framework: 'cypress',
    label: `Cypress · ${label}`,
    language: 'javascript',
    api: apiOf(call),
    locator: call,
    code: call,
  }))
}

interface Primary {
  by: SelectorKind
  value: string
}

/** The default pick when there is one, else the first bundle locator that matches the picked element. */
function primaryOf(bundle: LetXPathBundle, candidates: SelectorCandidate[]): Primary | null {
  const pick = candidates.find((item) => isLetXPathPriorityPick(item))
  if (pick) return { by: pick.kind, value: pick.expression }
  const fallback = bundle.locators.find((item) => item.intendedMatched === true)
  return fallback ? { by: fallback.kind, value: fallback.expression } : null
}

/** Page-object names from upstream, falling back to the variable name when upstream left one out. */
function pomNamesOf(bundle: LetXPathBundle): PomNames {
  const variable = bundle.pom.variableName || 'element'
  const method = bundle.pom.methodName || `${variable.charAt(0).toUpperCase()}${variable.slice(1)}`
  return { variable, method }
}

function primarySnippets(
  snapshot: SelectorSnapshot,
  bundle: LetXPathBundle,
  primary: Primary,
  options: SnippetOptions,
): FrameworkSnippet[] {
  const { by, value } = primary
  const names = pomNamesOf(bundle)
  // Typing actions for inputs, click for everything else. Text reads are always offered.
  const input = snapshot.tag === 'input' || snapshot.tag === 'textarea'
  const actions: PomAction[] = [input ? 'send' : 'click', 'text']

  const out: FrameworkSnippet[] = [
    {
      framework: 'selenium',
      label: `Selenium · Java · ${KIND_LABEL[by]}`,
      language: 'java',
      api: JAVA_API[by],
      locator: value,
      code: seleniumJavaLocator(by, value),
    },
    {
      framework: 'selenium',
      label: `Selenium · C# · ${KIND_LABEL[by]}`,
      language: 'csharp',
      api: CSHARP_API[by],
      locator: value,
      code: seleniumCSharpLocator(by, value),
    },
    {
      framework: 'protractor',
      label: `Protractor · ${KIND_LABEL[by]}`,
      language: 'javascript',
      api: `by.${by}`,
      locator: value,
      code: protractorLocator(by, value),
    },
  ]
  for (const { language, name, lang } of POM_LANGUAGES) {
    for (const action of actions) {
      out.push({
        framework: 'pom',
        label: `POM · ${name} · ${action}`,
        language: lang,
        // Language in the api keeps the two POM languages apart in the React key.
        api: `${language}.${action}`,
        locator: value,
        code: pomSnippet({
          language,
          action,
          by,
          value,
          names,
          templates: options.pomTemplates?.[language],
        }),
      })
    }
  }
  return out
}

/** LetXPath snippets for the picked element. Empty when the snapshot carries no bundle (legacy or devtools). */
export function letxpathSnippets(
  snapshot: SelectorSnapshot,
  candidates: SelectorCandidate[],
  options: SnippetOptions = {},
): FrameworkSnippet[] {
  const bundle = snapshot.letxpath
  if (!bundle) return []
  const primary = primaryOf(bundle, candidates)
  return [
    ...playwrightSnippets(bundle),
    ...cypressSnippets(bundle),
    ...(primary ? primarySnippets(snapshot, bundle, primary, options) : []),
  ]
}
