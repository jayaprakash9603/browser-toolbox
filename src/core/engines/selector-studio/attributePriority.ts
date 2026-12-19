import { DEFAULT_ATTRIBUTE_PRIORITY } from './letxpathTypes'

/**
 * Lowercase HTML attribute name. Names end up inside XPath predicates (`@name`), so quotes, spaces and brackets are
 * rejected here rather than escaped.
 */
const ATTRIBUTE_NAME = /^[a-z_][a-z0-9_.:-]*$/

export function normalizeAttributeName(value: string): string {
  return value.trim().toLowerCase()
}

export function isValidAttributeName(value: string): boolean {
  return ATTRIBUTE_NAME.test(normalizeAttributeName(value))
}

/**
 * Normalized, valid, unique names in their saved order. Anything unusable is dropped, and an empty result falls back
 * to DEFAULT_ATTRIBUTE_PRIORITY so the picker always has at least one attribute to try.
 */
export function sanitizeAttributePriority(value: unknown): string[] {
  const names: string[] = []
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== 'string') continue
      const name = normalizeAttributeName(item)
      if (isValidAttributeName(name) && !names.includes(name)) names.push(name)
    }
  }
  return names.length ? names : [...DEFAULT_ATTRIBUTE_PRIORITY]
}
