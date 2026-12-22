export function stripPatternMetadata(raw) {
  if (typeof raw !== 'string') return ''
  const semi = raw.indexOf('\\;')
  const base = semi === -1 ? raw : raw.slice(0, semi)
  return base.trim()
}

export function toRegexSource(raw) {
  const base = stripPatternMetadata(raw)
  if (!base) return null
  try {
    new RegExp(base, 'i')
    return base
  } catch {
    return null
  }
}

export function toList(value) {
  if (value == null) return []
  if (Array.isArray(value)) return value
  return [value]
}

export function toStringList(field) {
  return toList(field).map(stripPatternMetadata).filter(Boolean)
}

export function toJsMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const out = {}
  for (const [key, raw] of Object.entries(value)) {
    const pattern = toRegexSource(String(raw))
    out[key] = pattern ?? ''
  }
  return Object.keys(out).length ? out : undefined
}

export function toKeyedMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const out = {}
  for (const [key, raw] of Object.entries(value)) {
    const pattern = raw === '' ? '' : toRegexSource(String(raw))
    if (raw !== '' && !pattern) continue
    out[key] = pattern ?? ''
  }
  return Object.keys(out).length ? out : undefined
}