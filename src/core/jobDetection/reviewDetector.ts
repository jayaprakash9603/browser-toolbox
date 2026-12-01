import { isApplicationEndPath } from './pageRules'

export type ReviewPageKind = 'NONE' | 'READ_ONLY_REVIEW' | 'REVIEW_MODE_WITH_EDITABLE_FIELDS'

export interface ReviewPageDetection {
  kind: ReviewPageKind
  heading: string | null
  hasCandidateSummary: boolean
  hasResumeSummary: boolean
  hasQuestionSummary: boolean
  hasEditActions: boolean
  hasFinalSubmit: boolean
  editableFieldCount: number
}

const REVIEW_HEADING_RE =
  /\b(review\s+(?:your\s+)?application|application\s+summary|verify\s+(?:your\s+)?details|preview\s+application|confirm\s+your\s+(?:application|details))\b/i
const EDIT_RE = /\b(edit|change|go back|back to (?:form|application))\b/i
const SUBMIT_RE = /\b(submit(?:\s+(?:your|my|the)?\s*application)?|confirm(?:\s+and)?\s+apply|apply)\b/i
const RESUME_RE = /\b(resume|cv|curriculum vitae)\b/i
const QUESTION_RE = /\b(question|additional information|cover letter)\b/i

export function detectReviewPage(input: {
  pathname: string
  headings: readonly string[]
  bodyText: string
  buttonLabels: readonly string[]
  editableFieldCount: number
}): ReviewPageDetection {
  const heading = input.headings.find((item) => REVIEW_HEADING_RE.test(item)) ?? null
  const headingHit = Boolean(heading) || REVIEW_HEADING_RE.test(input.bodyText) || isApplicationEndPath(input.pathname)
  const hasEditActions = input.buttonLabels.some((label) => EDIT_RE.test(label))
  const hasFinalSubmit = input.buttonLabels.some((label) => SUBMIT_RE.test(label))
  const hasResumeSummary = RESUME_RE.test(input.bodyText)
  const hasQuestionSummary = QUESTION_RE.test(input.bodyText)
  const hasCandidateSummary = /\b(name|email|phone)\b/i.test(input.bodyText)
  if (!headingHit) {
    return {
      kind: 'NONE',
      heading: null,
      hasCandidateSummary,
      hasResumeSummary,
      hasQuestionSummary,
      hasEditActions,
      hasFinalSubmit,
      editableFieldCount: input.editableFieldCount,
    }
  }
  const kind: ReviewPageKind =
    input.editableFieldCount >= 2 ? 'REVIEW_MODE_WITH_EDITABLE_FIELDS' : 'READ_ONLY_REVIEW'
  return {
    kind,
    heading,
    hasCandidateSummary,
    hasResumeSummary,
    hasQuestionSummary,
    hasEditActions,
    hasFinalSubmit,
    editableFieldCount: input.editableFieldCount,
  }
}

export function shouldVerifyReviewWithAi(detection: ReviewPageDetection, formConfidence: number): boolean {
  if (detection.kind === 'NONE') return false
  return formConfidence < 50 || (detection.kind === 'REVIEW_MODE_WITH_EDITABLE_FIELDS' && !detection.heading)
}
