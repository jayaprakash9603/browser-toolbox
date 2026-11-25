/**
 * Read-only DOM contract for user-initiated capture. Extractors must not mutate the page.
 */
export type CaptureDomField = {
  key: string
  label: string
  value: string
}

export type GenericDomCapture = {
  readonly schemaVersion: 1
  pageUrl: string
  pageTitle: string
  fields: CaptureDomField[]
}

export function extractGenericDom(document: Document, pageUrl: string): GenericDomCapture {
  const title =
    document.querySelector<HTMLElement>('[data-job-title], h1')?.textContent?.trim() ??
    document.title.trim()
  const company =
    document.querySelector<HTMLElement>('[data-company], [itemprop="hiringOrganization"]')?.textContent?.trim() ??
    ''
  const location =
    document.querySelector<HTMLElement>('[data-job-location], [itemprop="jobLocation"]')?.textContent?.trim() ??
    ''

  const fields: CaptureDomField[] = []
  if (title) fields.push({ key: 'job_title', label: 'Job title', value: title })
  if (company) fields.push({ key: 'company', label: 'Company', value: company })
  if (location) fields.push({ key: 'location', label: 'Location', value: location })

  return {
    schemaVersion: 1,
    pageUrl,
    pageTitle: document.title.trim(),
    fields,
  }
}