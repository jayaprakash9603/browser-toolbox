import { isEdgeRuntime, isFirefoxRuntime } from '@/platform/browser'
import { formatFileSize } from '@/core/support/diagnostics'

export const SUPPORT_EMAIL = 'contact@quickcalci.com'

export const CHROME_STORE_LISTING_URL =
  'https://chromewebstore.google.com/detail/one-panel/ppanklldbegjgaalfliiicologfoggfo'

/** Microsoft Edge Add-ons listing. The Chromium zip is shared, so Edge chooses this at runtime. */
export const EDGE_STORE_LISTING_URL =
  'https://microsoftedge.microsoft.com/addons/detail/one-panel/plochclbdimjmjmfpaeofdinikpjpefp'

/** Firefox Add-ons listing. The Firefox build chooses this at runtime. */
export const FIREFOX_STORE_LISTING_URL = 'https://addons.mozilla.org/en-US/firefox/addon/one-panel/'

/** Chrome Web Store listing, kept for callers that want the Chromium default. */
export const STORE_LISTING_URL = CHROME_STORE_LISTING_URL

export function storeListingUrl(): string {
  if (isFirefoxRuntime()) return FIREFOX_STORE_LISTING_URL
  if (isEdgeRuntime()) return EDGE_STORE_LISTING_URL
  return CHROME_STORE_LISTING_URL
}

export const ISSUE_TRACKER_URL = 'https://github.com/jayaprakash9603/browser-toolbox/issues/new'

export const FEEDBACK_SUBJECT = 'One Panel — Feedback'

const MAX_ISSUE_URL_BODY = 6000

export interface IssueAttachment {
  name: string
  size: number
}

export interface IssueReport {
  title: string
  toolName: string
  kind?: string
  description: string
  steps: string
  diagnostics: string
  attachments?: readonly IssueAttachment[]
}

export function buildReportBody(report: IssueReport): string {
  const attachments = report.attachments ?? []
  const attachmentLines = attachments
    .map((file) => `- ${file.name} (${formatFileSize(file.size)})`)
    .join('\n')
  const sections = [
    `**Tool:** ${report.toolName}`,
    report.kind?.trim() ? `**Type:** ${report.kind.trim()}` : '',
    `**Description**\n${report.description.trim()}`,
    report.steps.trim() ? `**Steps to reproduce**\n${report.steps.trim()}` : '',
    attachmentLines
      ? `**Attachments (not uploaded from the panel — add them on GitHub or email):**\n${attachmentLines}`
      : '',
    report.diagnostics.trim() ? `**Diagnostics**\n${report.diagnostics.trim()}` : '',
  ]
  return sections.filter(Boolean).join('\n\n')
}

export function buildIssueUrl(report: IssueReport): string {
  const params = new URLSearchParams({
    title: report.title.trim(),
    body: buildReportBody(report).slice(0, MAX_ISSUE_URL_BODY),
  })
  return `${ISSUE_TRACKER_URL}?${params.toString()}`
}

export function buildMailtoUrl(subject: string, body = ''): string {
  const query = [`subject=${encodeURIComponent(subject)}`]
  if (body) query.push(`body=${encodeURIComponent(body)}`)
  return `mailto:${SUPPORT_EMAIL}?${query.join('&')}`
}

export function formatDiagnostics(input: {
  version: string
  userAgent: string
  route: string
  theme: string
}): string {
  return [
    `Extension version: ${input.version}`,
    `Browser: ${input.userAgent}`,
    `Panel route: ${input.route}`,
    `Theme: ${input.theme}`,
  ].join('\n')
}
