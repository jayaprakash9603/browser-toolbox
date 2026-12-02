import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import * as ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { SETTINGS_SEARCH_ENTRIES } from '@/app/pages/settings/settingsSearchEntries'
import { CATEGORIES } from '@/core/registry/categories'
import { toolRegistry } from '@/core/registry'
import i18n from '@/i18n'
import { registerModules } from '@/modules'

const localeModules = import.meta.glob('../src/i18n/locales/*En.ts', { eager: true })

function isStringMap(value: unknown): value is Record<string, string> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.values(value).every((item) => typeof item === 'string'),
  )
}

/** Boot catalog plus lazy `registerToolLocale` dictionaries. */
function englishCatalog(): Record<string, unknown> {
  const translations = { ...(i18n.getResourceBundle('en', 'translation') as Record<string, unknown>) }
  for (const mod of Object.values(localeModules)) {
    for (const value of Object.values(mod as Record<string, unknown>)) {
      if (isStringMap(value)) Object.assign(translations, value)
    }
  }
  return translations
}

function listTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name)
    return entry.isDirectory() ? listTypeScriptFiles(file) : /\.tsx?$/.test(file) ? [file] : []
  })
}

function collectTranslationKeys(
  text: string,
  filePath: string,
): Array<{ key: string; hasCount: boolean }> {
  const source = ts.createSourceFile(
    filePath,
    text,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const keys: Array<{ key: string; hasCount: boolean }> = []
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const expression = node.expression
      const name = ts.isIdentifier(expression)
        ? expression.text
        : ts.isPropertyAccessExpression(expression)
          ? expression.name.text
          : ''
      const key = node.arguments[0]
      if (
        name === 't' &&
        key &&
        (ts.isStringLiteral(key) || ts.isNoSubstitutionTemplateLiteral(key))
      ) {
        const options = node.arguments[1]
        const hasCount =
          options &&
          ts.isObjectLiteralExpression(options) &&
          options.properties.some((property) =>
            ts.isPropertyAssignment(property)
              ? property.name.getText() === 'count'
              : ts.isShorthandPropertyAssignment(property) && property.name.text === 'count',
          )
        keys.push({ key: key.text, hasCount: Boolean(hasCount) })
      }
    }
    if (
      ts.isJsxAttribute(node) &&
      node.name.getText(source) === 'i18nKey' &&
      node.initializer &&
      ts.isStringLiteral(node.initializer)
    ) {
      keys.push({ key: node.initializer.text, hasCount: false })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return keys
}

function hasEnglishKey(
  translations: Record<string, unknown>,
  key: string,
  hasCount: boolean,
): boolean {
  if (Object.hasOwn(translations, key)) return true
  return (
    hasCount &&
    Object.hasOwn(translations, `${key}_one`) &&
    Object.hasOwn(translations, `${key}_other`)
  )
}

describe('English localization', () => {
  it('initializes English as the supported and fallback locale', () => {
    expect(i18n.language).toBe('en')
    expect(i18n.options.supportedLngs).toContain('en')
    expect(i18n.options.fallbackLng).toEqual(['en'])
  })

  it('translates common labels and plural counts', () => {
    expect(i18n.t('nav.home')).toBe('Home')
    expect(i18n.t('common.entries', { count: 1 })).toBe('1 entry stored locally.')
    expect(i18n.t('common.entries', { count: 2 })).toBe('2 entries stored locally.')
  })

  it('registers Font Inspector copy when the tool locale loads', async () => {
    await import('@/tools/design/font-inspector/i18n')
    expect(i18n.t('design.fontInspector.title')).toBe('Font Inspector')
    expect(i18n.t('design.fontInspector.subtitle')).toBe(
      'Hover any text on the page to see font family, size, weight, and line height.',
    )
  })

  it('registers Internet Monitor and Speed Test card copy when the monitor locale loads', async () => {
    await import('@/features/netmon/i18n')
    expect(i18n.t('speedtest.monitor.title')).toBe('Speed test')
    expect(i18n.t('speedtest.monitor.never')).toBe('No tests run yet')
    expect(i18n.t('netmon.popover.open')).toBe('Open monitor')
  })

  it('registers All tools viewer copy when the catalog hook loads', async () => {
    await import('@/app/pages/all-tools/useToolCatalog')
    expect(i18n.t('allTools.viewer.allDescription')).toBe('Every tool in the toolbox, A to Z.')
    expect(i18n.t('allTools.viewer.open')).toBe('Open full view')
  })

  it('registers Settings copy used by site, form, recorder, and React DevTools rows', async () => {
    await Promise.all([
      import('@/tools/sites/youtube/i18n'),
      import('@/tools/sites/whatsapp/i18n'),
      import('@/tools/sites/instagram/i18n'),
      import('@/tools/productivity/form-autofill/i18n'),
      import('@/tools/productivity/web-notes/i18n'),
      import('@/tools/developer/react-devtools/i18n'),
      import('@/tools/screenshots/recorder/i18n'),
    ])
    expect(i18n.t('sites.youtube.settings.title')).toBe('YouTube Control Panel')
    expect(i18n.t('sites.youtube.settings.link')).toBe('Open YouTube Control Panel')
    expect(i18n.t('sites.whatsapp.settings.title')).toBe('WhatsApp')
    expect(i18n.t('sites.whatsapp.settings.link')).toBe('Open WhatsApp panel')
    expect(i18n.t('sites.instagram.settings.title')).toBe('Instagram Control Panel')
    expect(i18n.t('sites.instagram.settings.link')).toBe('Open Instagram Control Panel')
    expect(i18n.t('formMemory.settings.enabled')).toBe('Enable form autofill')
    expect(i18n.t('formMemory.settings.enabledHint')).toMatch(/Turn off to stop scanning/)
    expect(i18n.t('formMemory.settings.learn')).toBe('Remember form entries')
    expect(i18n.t('formMemory.settings.review')).toBe('Review before filling')
    expect(i18n.t('formMemory.settings.manage')).toBe('Review saved form entries')
    expect(i18n.t('webNotes.settings.enabled')).toBe('Enable Web Notes & Comments')
    expect(i18n.t('webNotes.settings.manage')).toBe('Open Web Notes')
    expect(i18n.t('reactDevtools.settingsTitle')).toBe('React DevTools')
    expect(i18n.t('reactDevtools.enabledHint')).toMatch(/Injects the React DevTools hook/)
    expect(i18n.t('reactDevtools.settingsLink')).toBe('Open React DevTools tool')
    expect(i18n.t('recorder.settings.enabled')).toBe('Screen recording')
  })

  it('provides English catalog entries for settings and tool search label keys', () => {
    registerModules()
    const translations = englishCatalog()
    const missingKeys: string[] = []

    for (const entry of SETTINGS_SEARCH_ENTRIES) {
      if (!hasEnglishKey(translations, entry.labelKey, false)) missingKeys.push(entry.labelKey)
    }

    for (const tool of toolRegistry.getAll()) {
      for (const entry of tool.searchEntries ?? []) {
        if (entry.labelKey.includes('${')) continue
        if (!hasEnglishKey(translations, entry.labelKey, false)) {
          missingKeys.push(`${tool.id}/${entry.id}: ${entry.labelKey}`)
        }
      }
    }

    expect(missingKeys).toEqual([])
  })

  it('provides English names and descriptions for every registered item', () => {
    registerModules()
    const translations = englishCatalog()
    const missingKeys: string[] = []

    for (const tool of toolRegistry.getAll()) {
      for (const field of ['name', 'description']) {
        const key = `tools.${tool.id}.${field}`
        if (!hasEnglishKey(translations, key, false)) missingKeys.push(key)
      }
    }

    for (const category of CATEGORIES) {
      for (const field of ['name', 'description']) {
        const key = `categories.${category.id}.${field}`
        if (!hasEnglishKey(translations, key, false)) missingKeys.push(key)
      }
    }

    expect(missingKeys).toEqual([])
  })

  it('resolves every statically referenced translation key', () => {
    const sourceRoot = resolve(process.cwd(), 'src')
    const missingKeys = new Set<string>()
    const translations = englishCatalog()

    for (const file of listTypeScriptFiles(sourceRoot)) {
      const text = readFileSync(file, 'utf8')
      if (!/\bt\s*\(|\bi18nKey\s*=/.test(text)) continue
      for (const { key, hasCount } of collectTranslationKeys(text, file)) {
        if (!hasEnglishKey(translations, key, hasCount)) {
          missingKeys.add(`${relative(sourceRoot, file)}: ${key}`)
        }
      }
    }

    expect([...missingKeys]).toEqual([])
  }, 20_000)
})
