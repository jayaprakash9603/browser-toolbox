/** Validation issues, JSON Pointer helpers, and offset-to-position mapping. */
export const ISSUE_CODES = [
  'PARSE_JSON',
  'PARSE_YAML',
  'PARSE_XML',
  'MISSING_REQUIRED',
  'INVALID_TYPE',
  'OUT_OF_RANGE',
  'DUPLICATE_ID',
  'UNKNOWN_REF',
  'LIMIT_EXCEEDED',
  'UNSAFE_URL',
  'UNSUPPORTED_VERSION',
  'UNKNOWN_KEY',
] as const

export type IssueCode = (typeof ISSUE_CODES)[number]

export interface MindMapIssue {
  code: IssueCode
  severity: 'error' | 'warning'
  /** JSON Pointer into the input document, `''` for the document itself. */
  path: string
  /** 1-based; 0 when the location is not known yet. */
  line: number
  column: number
  message: string
  hint?: string
}

export function makeIssue(
  code: IssueCode,
  path: string,
  message: string,
  options: { severity?: 'error' | 'warning'; hint?: string } = {},
): MindMapIssue {
  return {
    code,
    severity: options.severity ?? (code === 'UNKNOWN_KEY' ? 'warning' : 'error'),
    path,
    line: 0,
    column: 0,
    message,
    hint: options.hint,
  }
}

export function pointerFromSegments(segments: readonly (string | number)[]): string {
  return segments
    .map((segment) => `/${String(segment).replace(/~/g, '~0').replace(/\//g, '~1')}`)
    .join('')
}

export function pointerToSegments(pointer: string): string[] {
  if (pointer === '') return []
  return pointer
    .slice(1)
    .split('/')
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
}

export function createLineIndex(
  text: string,
): (offset: number) => { line: number; column: number } {
  const starts = [0]
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return (offset: number) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (starts[mid] <= offset) low = mid
      else high = mid - 1
    }
    return { line: low + 1, column: offset - starts[low] + 1 }
  }
}

/** Attaches line and column to issues. `locate` maps a JSON Pointer to a position. */
export function withLocation(
  issues: MindMapIssue[],
  locate: (pointer: string) => { line: number; column: number },
): MindMapIssue[] {
  return issues.map((item) => {
    if (item.line > 0) return item
    const position = locate(item.path)
    return { ...item, line: position.line, column: position.column }
  })
}
