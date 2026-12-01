import { isApplicationEndPath } from './pageRules'
import type {
  FieldCategory,
  FieldMetadata,
  FormAnalysisResult,
  ResumeUploadMetadata,
  SemanticSignals,
  WizardStepInfo,
} from './types'

/**
 * Hard privacy deny-list: fields matching any of these patterns are ALWAYS ignored
 * (neither inspected for values nor included in emitted field metadata).
 */
const SENSITIVE_FIELD_RE =
  /\b(password|passwd|pwd|passcode|otp|one[- ]?time|verification[- ]?code|pin[- ]?code|cvv|cvc|card[- ]?number|credit[- ]?card|debit[- ]?card|expiry|iban|routing[- ]?number|account[- ]?number|bank[- ]?account|ssn|social[- ]?security|aadhaar|aadhar|pan[- ]?card|pan[- ]?number|passport|driver.?s?[- ]?licen[cs]e|national[- ]?id|tax[- ]?id|tin|sin|birth[- ]?date|date[- ]?of[- ]?birth|dob)\b/i

const SENSITIVE_AUTOCOMPLETE_PREFIXES = ['cc-', 'current-password', 'new-password', 'one-time-code']

const FIELD_CATEGORY_RULES: ReadonlyArray<[FieldCategory, RegExp]> = [
  ['resume', /\b(resume|curriculum[- ]?vitae|\bcv\b|upload[- ]?resume|upload[- ]?cv|attach[- ]?resume)\b/i],
  ['cover_letter', /\b(cover[- ]?letter|motivation[- ]?letter|supporting[- ]?doc|portfolio[- ]?file)\b/i],
  [
    'personal',
    /\b(first[- ]?name|last[- ]?name|full[- ]?name|given[- ]?name|family[- ]?name|middle[- ]?name|legal[- ]?name|e-?mail|phone|mobile|telephone|contact[- ]?number|current[- ]?location|address|street|city|state|province|postal|zip[- ]?code|country)\b/i,
  ],
  [
    'professional',
    /\b(current[- ]?company|employer|organization|designation|current[- ]?title|job[- ]?title|total[- ]?experience|relevant[- ]?experience|years?[- ]?of[- ]?experience|current[- ]?(?:ctc|salary|compensation)|expected[- ]?(?:ctc|salary|compensation)|desired[- ]?salary|notice[- ]?period|(linkedin|github|portfolio)(\s*(url|profile|username|handle|link))?|personal[- ]?site|website)\b/i,
  ],
  [
    'education',
    /\b(college|university|school|institution|degree|qualification|branch|specialization|major|minor|graduation|passing[- ]?year|cgpa|gpa|percentage|grade|education)\b/i,
  ],
  [
    'eligibility',
    /\b(work[- ]?authori[sz]ation|visa|sponsorship|legally[- ]?authorized|eligible[- ]?to[- ]?work|availability|start[- ]?date|relocat|willing[- ]?to[- ]?travel|background[- ]?check|18[- ]?years|citizen|right[- ]?to[- ]?work)\b/i,
  ],
  [
    'application_question',
    /\b(why[- ]?do[- ]?you|why[- ]?are[- ]?you|how[- ]?did[- ]?you[- ]?hear|referred[- ]?by|referral|years?[- ]?experience[- ]?with|proficiency|tell[- ]?us|describe|question|additional[- ]?information|confirm|agree|acknowledge|consent)\b/i,
  ],
]

const RESUME_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'rtf', 'txt', 'odt'])

const APPLY_KEYWORD_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ['Apply Now', /\bapply\s+now\b/i],
  ['Apply for this Job', /\bapply\s+for\s+(?:this\s+)?(?:job|role|position)\b/i],
  ['Submit Application', /\bsubmit\s+(?:your\s+|my\s+)?application\b/i],
  ['Start Application', /\bstart\s+(?:your\s+)?application\b/i],
  ['Easy Apply', /\beasy\s+apply\b/i],
  ['Quick Apply', /\bquick\s+apply\b/i],
  ['Send Application', /\bsend\s+(?:my\s+|your\s+)?application\b/i],
  ['Complete Application', /\bcomplete\s+(?:my\s+|your\s+)?application\b/i],
  ['Finish Application', /\bfinish\s+(?:and\s+submit|application)\b/i],
  ['Confirm and Apply', /\bconfirm\s+and\s+apply\b/i],
  ['Submit and Apply', /\bsubmit\s+and\s+apply\b/i],
  ['Apply', /^apply$/i],
]

const FORM_KEYWORD_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ['Upload Resume', /\bupload\s+(?:your\s+)?(?:resume|cv)\b/i],
  ['Attach Resume', /\battach\s+(?:your\s+)?(?:resume|cv)\b/i],
  ['Candidate Information', /\bcandidate\s+(?:information|details|profile)\b/i],
  ['Personal Details', /\bpersonal\s+(?:details|information)\b/i],
  ['Work Experience', /\bwork\s+experience\b/i],
  ['Education Details', /\beducation(?:\s+details|\s+history)?\b/i],
  ['Application Questions', /\bapplication\s+questions\b/i],
  ['Submit Your Application', /\bsubmit\s+your\s+application\b/i],
  ['Job Description', /\b(?:job\s+description|about\s+the\s+role|responsibilities|qualifications)\b/i],
]

const STEP_REGEX = /\b(?:step|page|stage)\s+(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b/i
const REVIEW_HEADING_RE = /\b(review\s+(?:your\s+)?application|application\s+summary|verify\s+(?:your\s+)?details|preview\s+application)\b/i
const CAPTCHA_RE = /(recaptcha|hcaptcha|turnstile|cf-turnstile|captcha)/i
const REQUISITION_TEXT_RE = /\b(?:requisition|req\.?\s*id|job\s*id|posting\s*id|vacancy\s*id)\b/i

/** Collects elements matching a selector across standard DOM and open Shadow DOM roots (bounded). */
export function querySelectorAllDeep<T extends Element = Element>(
  root: Document | ShadowRoot | Element,
  selector: string,
  maxNodes = 400,
): T[] {
  const results: T[] = []
  const queue: Array<Document | ShadowRoot | Element> = [root]
  let visitedRoots = 0
  const maxRoots = 40

  while (queue.length > 0 && results.length < maxNodes && visitedRoots < maxRoots) {
    const current = queue.shift()!
    visitedRoots += 1
    try {
      const matched = current.querySelectorAll<T>(selector)
      for (const el of matched) {
        results.push(el)
        if (results.length >= maxNodes) break
      }
      const allChildren = current.querySelectorAll('*')
      for (const child of allChildren) {
        if (child.shadowRoot && visitedRoots + queue.length < maxRoots) {
          queue.push(child.shadowRoot)
        }
      }
    } catch {
      /* ignore inaccessible shadow root */
    }
  }
  return results
}

const NON_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'])

/**
 * Bounded visible-ish text for classification. Unlike `textContent`, text nodes are
 * separated by spaces, so adjacent blocks ("Job Description" + "abc") stay word-separated,
 * and script/style/template content is skipped.
 */
export function boundedText(root: Node | null | undefined, max: number): string {
  if (!root) return ''
  const doc = root.ownerDocument ?? (root as Document)
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const parts: string[] = []
  let length = 0
  let node = walker.nextNode()
  while (node && length < max) {
    const parent = node.parentElement
    if (!parent || !NON_TEXT_PARENTS.has(parent.tagName)) {
      const text = node.textContent ?? ''
      parts.push(text)
      length += text.length + 1
    }
    node = walker.nextNode()
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, max)
}

function isElementVisible(el: Element): boolean {
  const htmlEl = el as HTMLElement
  if (htmlEl.hidden) return false
  if (el.getAttribute('aria-hidden') === 'true') return false
  if (el instanceof HTMLInputElement && el.type === 'hidden') return false
  const styleAttr = el.getAttribute('style') ?? ''
  if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(styleAttr)) return false
  return true
}

function labelForControl(el: Element, doc: Document): string {
  const pieces: string[] = []
  const ariaLabel = el.getAttribute('aria-label')
  if (ariaLabel) pieces.push(ariaLabel)

  const labelledBy = el.getAttribute('aria-labelledby')
  if (labelledBy) {
    for (const id of labelledBy.split(/\s+/)) {
      const ref = doc.getElementById(id)
      if (ref?.textContent) pieces.push(ref.textContent)
    }
  }

  const id = el.getAttribute('id')
  if (id) {
    try {
      const explicit = doc.querySelector(`label[for="${CSS.escape(id)}"]`)
      if (explicit?.textContent) pieces.push(explicit.textContent)
    } catch {
      const labels = doc.querySelectorAll('label[for]')
      for (const l of labels) {
        if (l.getAttribute('for') === id && l.textContent) {
          pieces.push(l.textContent)
          break
        }
      }
    }
  }

  const wrappingLabel = el.closest('label')
  if (wrappingLabel?.textContent) pieces.push(wrappingLabel.textContent)

  const placeholder = el.getAttribute('placeholder')
  if (placeholder) pieces.push(placeholder)

  const name = el.getAttribute('name')
  if (name) pieces.push(name.replace(/[_\-[\].]+/g, ' '))

  const autoId = el.getAttribute('data-automation-id') || el.getAttribute('data-testid')
  if (autoId) pieces.push(autoId.replace(/[_\-.]+/g, ' '))

  const fieldsetLegend = el.closest('fieldset')?.querySelector('legend')?.textContent
  if (fieldsetLegend) pieces.push(fieldsetLegend)

  return pieces
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

export function isSensitiveField(el: Element, combinedLabel: string): boolean {
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase()
    if (type === 'password') return true
  }
  const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
  if (ac && SENSITIVE_AUTOCOMPLETE_PREFIXES.some((prefix) => ac.startsWith(prefix))) {
    return true
  }
  const attrs = [
    combinedLabel,
    el.getAttribute('name') || '',
    el.getAttribute('id') || '',
    el.getAttribute('data-testid') || '',
    el.getAttribute('data-automation-id') || '',
  ].join(' ')
  return SENSITIVE_FIELD_RE.test(attrs)
}

/** Site chrome (header search, filters) is never an application field. */
function isSiteChromeField(label: string, fieldType: string): boolean {
  if (fieldType === 'search' || fieldType === 'searchbox') return true
  return /\b(search|filter|jump\s+to|find a (repositor|file|user|project)|type \/ to)\b/i.test(label)
}

function classifyFieldCategory(label: string, fieldType: string, accept: string): FieldCategory {
  if (isSiteChromeField(label, fieldType)) return 'other'
  if (fieldType === 'file') {
    if (/\b(cover[- ]?letter|motivation)\b/i.test(label)) return 'cover_letter'
    if (/\b(resume|\bcv\b|curriculum)\b/i.test(label) || /\.(pdf|docx?)/i.test(accept)) return 'resume'
  }
  for (const [category, regex] of FIELD_CATEGORY_RULES) {
    if (regex.test(label)) return category
  }
  return 'other'
}

function fileExtFromName(name: string): string | null {
  const m = /\.([a-z0-9]{2,6})$/i.exec(name.trim())
  return m ? m[1].toLowerCase() : null
}

function detectUploadedResumeFromDom(doc: Document): { fileName: string | null; uploaded: boolean } {
  const textCandidates = querySelectorAllDeep<HTMLElement>(
    doc,
    '[data-automation-id*="resume"], [data-testid*="resume"], [class*="resume"], [class*="upload"], [class*="file-name"], [class*="attachment"], [role="status"]',
    120,
  )
  const fileNameRe = /\b([A-Za-z0-9 _().-]{2,80}\.(?:pdf|docx?|rtf|odt))\b/i
  for (const el of textCandidates) {
    if (!isElementVisible(el)) continue
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text || text.length > 300) continue
    const m = fileNameRe.exec(text)
    if (m?.[1]) {
      return { fileName: m[1].trim(), uploaded: true }
    }
  }
  return { fileName: null, uploaded: false }
}

function detectWizardInfo(doc: Document, pageUrl = ''): WizardStepInfo {
  const progressEls = querySelectorAllDeep<HTMLElement>(
    doc,
    '[role="progressbar"], progress, [class*="stepper"], [class*="wizard"], [class*="progress-step"], [data-automation-id*="progressBar"]',
    25,
  )
  const bodySnippet = (doc.body?.textContent || '').slice(0, 6000)
  const stepMatch = STEP_REGEX.exec(bodySnippet)
  let currentStep: number | null = stepMatch ? Number(stepMatch[1]) : null
  let totalSteps: number | null = stepMatch ? Number(stepMatch[2]) : null

  if (currentStep === null && progressEls.length > 0) {
    for (const el of progressEls) {
      const now = Number(el.getAttribute('aria-valuenow'))
      const max = Number(el.getAttribute('aria-valuemax'))
      if (Number.isFinite(now) && Number.isFinite(max) && max > 1 && max <= 12) {
        currentStep = now
        totalSteps = max
        break
      }
      const stepItems = el.querySelectorAll('li, [role="tab"], [class*="step"]')
      if (stepItems.length >= 2 && stepItems.length <= 12) {
        totalSteps = stepItems.length
        const activeIdx = [...stepItems].findIndex(
          (item) =>
            item.getAttribute('aria-current') === 'step' ||
            item.getAttribute('aria-selected') === 'true' ||
            /\b(active|current)\b/i.test(item.className || ''),
        )
        if (activeIdx >= 0) currentStep = activeIdx + 1
        break
      }
    }
  }

  let path: string
  try {
    path = pageUrl ? new URL(pageUrl).pathname : ''
  } catch {
    path = ''
  }
  const headings = [...doc.querySelectorAll('h1, h2, h3')].map((h) => h.textContent || '').join(' ')
  const isReviewStep = REVIEW_HEADING_RE.test(headings) || isApplicationEndPath(path)
  const isMultiStep = Boolean(
    (totalSteps && totalSteps >= 2) ||
      progressEls.length > 0 ||
      isReviewStep,
  )
  const isFinalStep = Boolean(
    isReviewStep || (currentStep !== null && totalSteps !== null && currentStep >= totalSteps),
  )

  return { isMultiStep, currentStep, totalSteps, isReviewStep, isFinalStep }
}

function detectValidationErrors(doc: Document): { hasErrors: boolean; summary: string | null } {
  const invalids = querySelectorAllDeep<HTMLElement>(
    doc,
    '[aria-invalid="true"], [role="alert"], [class*="error-message"], [class*="field-error"], [data-automation-id*="error"]',
    40,
  )
  const errorRe =
    /\b(required|please\s+(?:enter|fill|select|upload|provide|fix|complete)|invalid|cannot\s+be\s+blank|must\s+be|missing\s+field|fix\s+the\s+errors|submission\s+failed|unable\s+to\s+submit|something\s+went\s+wrong)\b/i
  for (const el of invalids) {
    if (!isElementVisible(el)) continue
    if (el.getAttribute('aria-invalid') === 'true') {
      return { hasErrors: true, summary: 'Required or invalid form fields detected' }
    }
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (text && text.length < 260 && errorRe.test(text)) {
      return { hasErrors: true, summary: text.slice(0, 160) }
    }
  }
  return { hasErrors: false, summary: null }
}

export function analyzeApplicationForms(doc: Document, pageUrl = ''): FormAnalysisResult {
  const nativeControls = querySelectorAllDeep<HTMLElement>(
    doc,
    'input, textarea, select, [role="combobox"], [role="listbox"], [role="textbox"], [contenteditable="true"]',
    250,
  )
  const forms = querySelectorAllDeep<HTMLFormElement>(doc, 'form', 20)

  const fields: FieldMetadata[] = []
  const categoriesSet = new Set<FieldCategory>()
  const seenKeys = new Set<string>()
  let resume: ResumeUploadMetadata = {
    detected: false,
    uploaded: false,
    fileName: null,
    fileType: null,
    status: 'none',
  }
  let coverLetterUploaded = false

  for (let idx = 0; idx < nativeControls.length; idx += 1) {
    const el = nativeControls[idx]
    const isFileInput = el instanceof HTMLInputElement && el.type === 'file'
    // Hidden file inputs are commonly triggered by custom styled "Upload Resume" buttons.
    if (!isFileInput && !isElementVisible(el)) continue
    if (el instanceof HTMLInputElement && ['submit', 'button', 'reset', 'image', 'hidden'].includes(el.type)) {
      continue
    }

    const label = labelForControl(el, doc)
    if (isSensitiveField(el, label)) continue

    const fieldType =
      el instanceof HTMLInputElement
        ? el.type || 'text'
        : el instanceof HTMLTextAreaElement
          ? 'textarea'
          : el instanceof HTMLSelectElement
            ? 'select'
            : el.getAttribute('role') || 'custom'
    const accept = el instanceof HTMLInputElement ? el.accept || '' : ''
    const category = classifyFieldCategory(label, fieldType, accept)

    const required =
      (el as HTMLInputElement).required === true ||
      el.getAttribute('aria-required') === 'true' ||
      /\*/.test(label)

    let populated: boolean
    let selected: boolean | undefined
    let hasFile: boolean | undefined
    let fileName: string | undefined
    let fileExtension: string | undefined

    if (el instanceof HTMLInputElement) {
      if (el.type === 'file') {
        const file = el.files?.[0]
        hasFile = Boolean(file)
        populated = hasFile
        if (file) {
          fileName = file.name.slice(0, 120)
          fileExtension = fileExtFromName(file.name) ?? undefined
        }
        if (category === 'resume' || (fileExtension && RESUME_EXTENSIONS.has(fileExtension))) {
          resume = {
            detected: true,
            uploaded: Boolean(file),
            fileName: fileName ?? resume.fileName,
            fileType: file?.type || fileExtension || resume.fileType,
            status: file ? 'selected' : resume.status === 'none' ? 'input_present' : resume.status,
          }
        } else if (category === 'cover_letter' && file) {
          coverLetterUploaded = true
        }
      } else if (el.type === 'checkbox' || el.type === 'radio') {
        selected = el.checked
        populated = el.checked
      } else {
        // Check length only — NEVER store personal input value!
        populated = el.value.trim().length > 0
      }
    } else if (el instanceof HTMLTextAreaElement) {
      populated = el.value.trim().length > 0
    } else if (el instanceof HTMLSelectElement) {
      populated = el.selectedIndex >= 0 && el.value.trim().length > 0
    } else {
      const textVal = (el.textContent || el.getAttribute('aria-valuetext') || '').trim()
      const placeholder = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || '').trim()
      populated = textVal.length > 0 && textVal !== placeholder
    }

    const key = `${category}:${(label || fieldType).toLowerCase().slice(0, 48)}:${idx}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)

    if (populated) categoriesSet.add(category)

    fields.push({
      key,
      category,
      fieldType,
      label: label || `${fieldType} field`,
      required,
      populated,
      ...(selected !== undefined ? { selected } : {}),
      ...(hasFile !== undefined ? { hasFile } : {}),
      ...(fileName ? { fileName } : {}),
      ...(fileExtension ? { fileExtension } : {}),
    })
  }

  // Fallback for drag-and-drop / custom uploaders where filename appears in DOM after upload
  if (!resume.uploaded) {
    const domResume = detectUploadedResumeFromDom(doc)
    if (domResume.uploaded && domResume.fileName) {
      const ext = fileExtFromName(domResume.fileName)
      resume = {
        detected: true,
        uploaded: true,
        fileName: domResume.fileName,
        fileType: ext,
        status: 'uploaded',
      }
      categoriesSet.add('resume')
    }
  }

  const populatedFields = fields.filter((f) => f.populated).length
  const requiredFields = fields.filter((f) => f.required).length
  const requiredPopulated = fields.filter((f) => f.required && f.populated).length
  const candidateCategories = new Set<FieldCategory>(['personal', 'professional', 'education', 'resume', 'eligibility'])
  const candidateFieldCount = fields.filter((f) => candidateCategories.has(f.category)).length
  const candidateFieldsPopulated = fields.filter((f) => candidateCategories.has(f.category) && f.populated).length
  const applicationQuestionsCompleted = fields.filter(
    (f) => (f.category === 'application_question' || f.category === 'eligibility') && f.populated,
  ).length

  const wizard = detectWizardInfo(doc, pageUrl)
  const errors = detectValidationErrors(doc)
  const hasCaptcha = Boolean(
    doc.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha') ||
      CAPTCHA_RE.test(doc.body?.className || ''),
  )

  const hasApplicationForm = Boolean(
    (resume.detected && fields.length >= 1) ||
      candidateFieldCount >= 2 ||
      (forms.length > 0 && candidateFieldCount >= 1 && (wizard.isMultiStep || fields.length >= 3)),
  )

  return {
    hasApplicationForm,
    formCount: forms.length,
    fields: fields.slice(0, 80),
    totalFields: fields.length,
    populatedFields,
    requiredFields,
    requiredPopulated,
    candidateFieldsPopulated,
    applicationQuestionsCompleted,
    categoriesPopulated: [...categoriesSet],
    resume,
    coverLetterUploaded,
    wizard,
    hasValidationErrors: errors.hasErrors,
    validationErrorSummary: errors.summary,
    hasCaptcha,
  }
}

export function analyzeSemanticSignals(doc: Document, pageUrl: string): SemanticSignals {
  const buttons = querySelectorAllDeep<HTMLElement>(
    doc,
    'button, a[role="button"], input[type="submit"], input[type="button"], a[href]',
    200,
  )
  const matchedApply = new Set<string>()
  let applyButtonsCount = 0
  let submitButtonsCount = 0

  for (const el of buttons) {
    if (!isElementVisible(el)) continue
    const label = (
      (el instanceof HTMLInputElement ? el.value : el.textContent) ||
      el.getAttribute('aria-label') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
    if (!label || label.length > 80) continue
    for (const [name, regex] of APPLY_KEYWORD_PATTERNS) {
      if (regex.test(label)) {
        matchedApply.add(name)
        applyButtonsCount += 1
        if (/\b(submit|send|complete|finish|confirm)\b/i.test(label)) {
          submitButtonsCount += 1
        }
        break
      }
    }
    if (
      !matchedApply.size &&
      /^(apply|submit)$/i.test(label)
    ) {
      applyButtonsCount += 1
      if (/^submit$/i.test(label)) submitButtonsCount += 1
    }
  }

  const bodyText = boundedText(doc.body, 15_000)
  const matchedFormKeywords: string[] = []
  for (const [name, regex] of FORM_KEYWORD_PATTERNS) {
    if (regex.test(bodyText)) matchedFormKeywords.push(name)
  }

  const hasJobDescriptionSection = Boolean(
    /\b(job\s+description|responsibilities|qualifications|requirements|what\s+you.?ll\s+do|about\s+the\s+role)\b/i.test(
      bodyText,
    ),
  )
  const hasRequisitionText = REQUISITION_TEXT_RE.test(bodyText)

  const jobCardCount = doc.querySelectorAll(
    '[data-job-id], [data-occludable-job-id], .job_seen_beacon, .jobTuple, [class*="job-card"]',
  ).length
  const isSearchResultsPage =
    /\/(search|jobs\/search|jobs-in-|find-jobs)/i.test(pageUrl) ||
    (jobCardCount >= 5 && submitButtonsCount === 0)

  return {
    applyButtonsCount,
    submitButtonsCount,
    matchedApplyKeywords: [...matchedApply],
    matchedFormKeywords,
    hasJobDescriptionSection,
    hasRequisitionText,
    isSearchResultsPage,
  }
}
