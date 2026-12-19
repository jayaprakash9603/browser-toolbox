/**
 * CSSOM serialize-an-identifier (https://drafts.csswg.org/cssom/#serialize-an-identifier).
 * Used when the runtime has no CSS.escape, such as jsdom. Browsers use CSS.escape directly.
 */
export function serializeCssIdentifier(value: string): string {
  const length = value.length
  const first = value.charCodeAt(0)
  let result = ''
  for (let index = 0; index < length; index += 1) {
    const code = value.charCodeAt(index)
    const char = value.charAt(index)
    if (code === 0x0000) {
      result += '\uFFFD'
    } else if (
      (code >= 0x0001 && code <= 0x001f) ||
      code === 0x007f ||
      (index === 0 && code >= 0x0030 && code <= 0x0039) ||
      (index === 1 && code >= 0x0030 && code <= 0x0039 && first === 0x002d)
    ) {
      result += `\\${code.toString(16)} `
    } else if (index === 0 && length === 1 && code === 0x002d) {
      result += `\\${char}`
    } else if (
      code >= 0x0080 ||
      code === 0x002d ||
      code === 0x005f ||
      (code >= 0x0030 && code <= 0x0039) ||
      (code >= 0x0041 && code <= 0x005a) ||
      (code >= 0x0061 && code <= 0x007a)
    ) {
      result += char
    } else {
      result += `\\${char}`
    }
  }
  return result
}

/** CSS.escape when available; otherwise the CSSOM identifier algorithm. */
export function escapeCssIdent(value: string): string {
  const css = (globalThis as { CSS?: { escape?: (input: string) => string } }).CSS
  if (css?.escape) return css.escape(value)
  return serializeCssIdentifier(value)
}

export function escapeCssAttr(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * XPath 1.0 string literal. Uses the opposite quote when possible;
 * `concat()` when the value contains both `'` and `"`.
 */
export function xpathLiteral(value: string): string {
  if (!value.includes('"')) return `"${value}"`
  if (!value.includes("'")) return `'${value}'`
  const parts: string[] = []
  let index = 0
  while (index < value.length) {
    const quote = value[index] === "'" ? '"' : "'"
    let end = index + 1
    while (end < value.length && value[end] !== quote) end += 1
    parts.push(`${quote}${value.slice(index, end)}${quote}`)
    index = end
  }
  return `concat(${parts.join(', ')})`
}

export function cssIdSelector(id: string): string {
  return `#${escapeCssIdent(id)}`
}

export function cssClassTokens(classes: string[]): string {
  return classes.map((cls) => `.${escapeCssIdent(cls)}`).join('')
}

export function cssAttrEquals(name: string, value: string): string {
  return `[${escapeCssIdent(name)}="${escapeCssAttr(value)}"]`
}
