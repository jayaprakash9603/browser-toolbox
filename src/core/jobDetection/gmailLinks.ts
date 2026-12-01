export function gmailPermalink(threadId: string | null | undefined, messageId?: string | null): string | null {
  const thread = (threadId || '').trim()
  if (!thread) return null
  const suffix = (messageId || '').trim()
  return suffix
    ? `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(thread)}/${encodeURIComponent(suffix)}`
    : `https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(thread)}`
}

export function buildGmailSearchQuery(input: {
  companyName?: string | null
  jobTitle?: string | null
  newerThanDays?: number
}): string {
  const parts = [`newer_than:${input.newerThanDays ?? 14}d`]
  const company = (input.companyName ?? '').replace(/"/g, '').trim()
  const title = (input.jobTitle ?? '').replace(/"/g, '').trim()
  const subjectBits = ['application', 'applied', '"thank you for applying"', 'received']
  parts.push(`(subject:(${subjectBits.join(' OR ')}))`)
  if (company) parts.push(`"${company}"`)
  if (title) parts.push(`"${title}"`)
  return parts.join(' ')
}
