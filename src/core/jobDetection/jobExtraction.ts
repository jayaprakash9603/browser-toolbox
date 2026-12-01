/**
 * Phase 3 extraction: refines the base extractor (`structuredData.ts`) with
 *  - structured-data validation against the visible page,
 *  - label/value aliases, Open Graph fallbacks,
 *  - work mode separated from physical location,
 *  - cleaned descriptions for non-structured pages,
 *  - Module 5.5 detail fields. Missing values stay null.
 */

import { boundedText } from './domAnalyzer'
import {
  extractLabeledFields,
  findCleanDescription,
  parseCount,
  parseDateOnly,
  parseExperience,
  parseSalary,
  splitList,
  splitLocationAndArrangement,
} from './extractionDetails'
import { isGenericJobTitle } from './pageRules'
import { deriveCompanyNameFromHost, extractDomainFromUrl } from './portals'
import { countJsonLdJobPostings, extractJobDataBase } from './structuredData'
import type { ExtractedJobData, JobDetailFields, PortalMatchResult } from './types'

function normalizeForMatch(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** True when the text appears in the visible page (script/style excluded by boundedText). */
export function textAppearsOnPage(doc: Document, text: string): boolean {
  const needle = normalizeForMatch(text)
  if (needle.length < 3) return false
  return normalizeForMatch(boundedText(doc.body, 40_000)).includes(needle)
}

function ogContent(doc: Document, property: string): string | null {
  const value = doc.querySelector(`meta[property="${property}"]`)?.getAttribute('content')
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  return text || null
}

/** Finds the first schema.org JobPosting in JSON-LD, including arrays and @graph. */
export function readJobPosting(doc: Document): Record<string, unknown> | null {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).slice(0, 20)
  const visit = (node: unknown, depth: number): Record<string, unknown> | null => {
    if (depth > 4 || !node || typeof node !== 'object') return null
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = visit(item, depth + 1)
        if (found) return found
      }
      return null
    }
    const obj = node as Record<string, unknown>
    const type = obj['@type']
    const isPosting = type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))
    if (isPosting) return obj
    return visit(obj['@graph'], depth + 1)
  }
  for (const script of scripts) {
    let parsed: unknown
    try {
      parsed = JSON.parse(script.textContent || '')
    } catch {
      continue
    }
    const found = visit(parsed, 0)
    if (found) return found
  }
  return null
}

function sourceOf(strategy: ExtractedJobData['sourceStrategy']): JobDetailFields['companySource'] {
  if (strategy === 'json_ld') return 'structured'
  if (strategy === 'portal_dom' || strategy === 'microdata') return 'dom'
  return 'title'
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function extractJobData(doc: Document, pageUrl: string, portal: PortalMatchResult): ExtractedJobData {
  const base = extractJobDataBase(doc, pageUrl, portal)
  const labeled = extractLabeledFields(doc)
  const listingFeed = countJsonLdJobPostings(doc) >= 2
  const posting = listingFeed ? null : readJobPosting(doc)
  const ogTitle = ogContent(doc, 'og:title')?.split(/\s+[|–—-]\s+/)[0] ?? null
  const ogDescription = ogContent(doc, 'og:description')
  const hostCompany =
    !portal.isKnownPortal && extractDomainFromUrl(pageUrl)
      ? deriveCompanyNameFromHost(extractDomainFromUrl(pageUrl) as string)
      : null

  // ---- Title: structured data must match the visible page -------------------------
  let jobTitle = base.jobTitle
  let titleValidated: boolean | null = null
  if (jobTitle) {
    titleValidated = textAppearsOnPage(doc, jobTitle)
    if (!titleValidated) {
      // The visible heading is the next most trustworthy source after labelled fields and Open Graph.
      const h1 = doc.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim() || null
      const alternative = labeled.title ?? ogTitle ?? h1
      if (alternative) jobTitle = alternative
    }
  } else {
    jobTitle = labeled.title ?? ogTitle ?? null
  }
  if (isGenericJobTitle(jobTitle)) jobTitle = null

  // ---- Company: a host-derived guess yields to labelled evidence ------------------
  let companyName = base.companyName
  let companySource: JobDetailFields['companySource'] = companyName ? sourceOf(base.sourceStrategy) : null
  const isHostGuess = companyName !== null && companyName === hostCompany
  if (labeled.company && (!companyName || isHostGuess)) {
    companyName = labeled.company
    companySource = 'label'
  } else if (isHostGuess) {
    companySource = 'host'
  }

  // ---- Location: arrangement words never become a location --------------------------
  const split = splitLocationAndArrangement(base.jobLocation ?? labeled.location ?? null)
  const labelledArrangement = labeled.workArrangement
    ? splitLocationAndArrangement(labeled.workArrangement).workMode
    : null
  const workMode = split.workMode ?? labelledArrangement ?? base.workMode

  // ---- Description: cleaned text for pages without structured descriptions ----------
  const structured = base.sourceStrategy === 'json_ld' || base.sourceStrategy === 'portal_dom'
  const jobDescription = structured
    ? base.jobDescription ?? findCleanDescription(doc) ?? ogDescription
    : findCleanDescription(doc) ?? base.jobDescription ?? ogDescription

  // ---- Detail fields (5.5) ---------------------------------------------------------
  const salary = parseSalary(labeled.salary ?? base.salaryRange)
  const experience = parseExperience(labeled.experience ?? base.experienceRequired)
  const details: JobDetailFields = {
    department: labeled.department ?? null,
    team: labeled.team ?? null,
    seniority: labeled.seniority ?? null,
    experienceMin: experience?.min ?? null,
    experienceMax: experience?.max ?? null,
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryCurrency: salary.currency,
    salaryPeriod: salary.period,
    postedDate: parseDateOnly(labeled.postedDate ?? asString(posting?.datePosted)),
    closingDate: parseDateOnly(labeled.closingDate ?? asString(posting?.validThrough)),
    benefits: splitList(labeled.benefits ?? null),
    requiredSkills: splitList(labeled.skills ?? null),
    educationRequirements: labeled.education ?? null,
    certifications: splitList(labeled.certifications ?? null),
    hiringManager: labeled.hiringManager ?? null,
    openings: parseCount(labeled.openings ?? null),
    companySource,
    structuredTitleValidated: titleValidated,
    aiAssistedFields: [],
  }

  return {
    ...base,
    jobTitle,
    companyName,
    jobLocation: split.location,
    workMode,
    employmentType: base.employmentType ?? labeled.employmentType ?? null,
    jobDescription,
    jobId: base.jobId ?? labeled.jobId ?? null,
    requisitionId: base.requisitionId ?? labeled.requisitionId ?? null,
    details,
  }
}
