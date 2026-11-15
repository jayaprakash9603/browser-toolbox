/** Compact browser/OS labels for the issue-report snapshot. Keep the raw user-agent in the report body. */

const BROWSER_PATTERNS: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Microsoft Edge'],
  [/OPR\/([\d.]+)/, 'Opera'],
  [/(?:Firefox|FxiOS)\/([\d.]+)/, 'Firefox'],
  [/(?:Chrome|CriOS)\/([\d.]+)/, 'Chrome'],
  [/Version\/([\d.]+).*Safari/, 'Safari'],
]

export function describeBrowser(userAgent: string): string {
  for (const [pattern, name] of BROWSER_PATTERNS) {
    const match = userAgent.match(pattern)
    if (match) return `${name} ${match[1]}`
  }
  return userAgent.trim() || 'Unknown browser'
}

export function describeOs(userAgent: string): string {
  const ios = userAgent.match(/(?:iPhone|iPad|iPod).*? OS ([\d_]+)/)
  if (ios) return `iOS ${ios[1].replace(/_/g, '.')}`
  const android = userAgent.match(/Android ([\d.]+)/)
  if (android) return `Android ${android[1]}`
  if (/Windows NT 10/.test(userAgent)) return 'Windows 10/11'
  if (/Windows/.test(userAgent)) return 'Windows'
  if (/CrOS/.test(userAgent)) return 'ChromeOS'
  if (/Mac OS X|Macintosh/.test(userAgent)) return 'macOS'
  if (/Linux/.test(userAgent)) return 'Linux'
  return 'Unknown OS'
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
