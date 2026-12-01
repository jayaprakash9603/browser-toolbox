import { isGenericJobTitle, isProfileLikeHeading } from './pageRules'
import {
  DEFAULT_CONFIDENCE_WEIGHTS,
  type ConfidenceBreakdown,
  type ConfidenceWeights,
  type ConfirmationSignals,
  type ExtractedJobData,
  type FormAnalysisResult,
  type PageClassification,
  type PortalMatchResult,
  type SemanticSignals,
} from './types'

/** URL step of the detection chain: careers/ATS path or a recognised job host. */
export function recruitmentUrlMatched(portal: PortalMatchResult): boolean {
  return Boolean(portal.isKnownPortal || portal.isAts || portal.isCareerPath || portal.matched)
}

export interface ScoringInputs {
  portal: PortalMatchResult
  job: ExtractedJobData
  form: FormAnalysisResult
  semantic: SemanticSignals
  confirmation: ConfirmationSignals
  submissionInteracted: boolean
  weights?: Partial<ConfidenceWeights>
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}

export function computeConfidence(inputs: ScoringInputs): ConfidenceBreakdown {
  const weights: ConfidenceWeights = {
    ...DEFAULT_CONFIDENCE_WEIGHTS,
    ...(inputs.weights ?? {}),
  }

  const urlMatched = recruitmentUrlMatched(inputs.portal)
  const descriptionSection = inputs.semantic.hasJobDescriptionSection
  const applyAction = inputs.semantic.applyButtonsCount > 0
  const requisition = Boolean(inputs.semantic.hasRequisitionText || inputs.job.jobId || inputs.job.requisitionId)
  const structuredJob =
    inputs.job.sourceStrategy === 'json_ld' || inputs.job.sourceStrategy === 'portal_dom'
  const rawTitle = Boolean(
    inputs.job.jobTitle &&
      inputs.job.jobTitle.length >= 3 &&
      !isGenericJobTitle(inputs.job.jobTitle) &&
      !isProfileLikeHeading(inputs.job.jobTitle),
  )
  // Title only counts after an earlier chain step (URL, description, apply, req, or schema).
  const titleCorroborated = urlMatched || descriptionSection || applyAction || requisition || structuredJob
  const longDescription = Boolean(inputs.job.jobDescription && inputs.job.jobDescription.length >= 160)
  const companyFromHost = inputs.job.details?.companySource === 'host'

  const signals: Record<keyof ConfidenceWeights, boolean> = {
    recognizedPortal: urlMatched,
    jobTitle: rawTitle && titleCorroborated,
    companyName: Boolean(
      inputs.job.companyName &&
        inputs.job.companyName.length >= 2 &&
        (urlMatched || structuredJob || !companyFromHost),
    ),
    jobDescription: descriptionSection || (longDescription && (urlMatched || structuredJob)),
    applicationForm: inputs.form.hasApplicationForm,
    candidateFieldsPopulated: inputs.form.candidateFieldsPopulated >= 2 || inputs.form.populatedFields >= 3,
    resumeUploaded: inputs.form.resume.uploaded,
    applicationQuestionsCompleted: inputs.form.applicationQuestionsCompleted >= 1,
    submissionButtonInteracted: inputs.submissionInteracted,
    confirmationMessage: inputs.confirmation.strong,
  }
  const chainBeforeFields = signals.recognizedPortal || signals.jobTitle || signals.jobDescription || applyAction

  const weightTotal =
    Object.values(weights).reduce((acc, value) => acc + Math.max(0, value), 0) || 100

  const weightedPoints = {} as Record<keyof ConfidenceWeights, number>
  let rawSum = 0
  for (const key of Object.keys(weights) as Array<keyof ConfidenceWeights>) {
    const pts = signals[key] ? Math.max(0, weights[key]) : 0
    weightedPoints[key] = pts
    rawSum += pts
  }

  let overallScore = clamp((rawSum / weightTotal) * 100)

  // Strict engineering invariant: high form completion alone must NEVER cross into strong submission
  if (!signals.submissionButtonInteracted && !signals.confirmationMessage) {
    overallScore = Math.min(overallScore, 69)
  }

  // Separate axis scores (each normalized 0-100)
  const portalConfidence = clamp(
    inputs.portal.score +
      (inputs.semantic.matchedApplyKeywords.length > 0 ? 15 : 0) +
      (inputs.semantic.hasRequisitionText ? 10 : 0) +
      (inputs.form.resume.detected ? 20 : 0),
  )

  let jobIdentityRaw = 0
  if (signals.jobTitle) jobIdentityRaw += 35
  if (signals.companyName) jobIdentityRaw += 30
  if (signals.jobDescription) jobIdentityRaw += 20
  if (inputs.job.jobLocation && chainBeforeFields) jobIdentityRaw += 8
  if ((inputs.job.jobId || inputs.job.requisitionId) && chainBeforeFields) jobIdentityRaw += 7
  let jobIdentityConfidence = clamp(jobIdentityRaw)

  let intentRaw = 0
  if (inputs.form.hasApplicationForm) intentRaw += 30
  if (inputs.form.populatedFields >= 1) intentRaw += 10
  if (signals.candidateFieldsPopulated) intentRaw += 20
  if (signals.resumeUploaded) intentRaw += 25
  if (signals.applicationQuestionsCompleted) intentRaw += 10
  if (inputs.form.wizard.isReviewStep || inputs.form.wizard.isFinalStep) intentRaw += 5
  // Fields without URL / title / description are profile chrome, not an application.
  if (!chainBeforeFields && (inputs.form.hasApplicationForm || inputs.form.populatedFields > 0)) {
    intentRaw = Math.max(0, intentRaw - 45)
  }
  let intentConfidence = clamp(intentRaw)
  if (!chainBeforeFields) {
    intentConfidence = Math.min(intentConfidence, 20)
    jobIdentityConfidence = Math.min(jobIdentityConfidence, 20)
    overallScore = Math.min(overallScore, 24)
  }

  let submissionRaw = 0
  if (inputs.confirmation.strong) {
    submissionRaw += 60
    if (inputs.submissionInteracted) submissionRaw += 25
    if (
      inputs.confirmation.identifiers.applicationId ||
      inputs.confirmation.identifiers.referenceNumber ||
      inputs.confirmation.identifiers.submissionId
    ) {
      submissionRaw += 15
    } else if (inputs.form.resume.uploaded || signals.candidateFieldsPopulated) {
      submissionRaw += 10
    }
  } else if (inputs.submissionInteracted) {
    submissionRaw += inputs.form.hasValidationErrors ? 15 : 45
    if (inputs.form.resume.uploaded) submissionRaw += 15
    if (signals.candidateFieldsPopulated) submissionRaw += 15
    if (inputs.confirmation.detected) submissionRaw += 15
  }
  if (inputs.confirmation.failureDetected) {
    submissionRaw = Math.min(submissionRaw, 20)
  }
  const submissionConfidence = clamp(submissionRaw)

  const band: ConfidenceBreakdown['band'] =
    overallScore >= 85
      ? 'strong_submission'
      : overallScore >= 70
        ? 'submission_likely'
        : overallScore >= 50
          ? 'in_progress'
          : overallScore >= 30
            ? 'potential'
            : 'low'

  return {
    overallScore,
    band,
    portalConfidence,
    jobIdentityConfidence,
    intentConfidence,
    submissionConfidence,
    signals,
    weightedPoints,
  }
}

export function classifyPageDeterministic(
  inputs: ScoringInputs,
  confidence: ConfidenceBreakdown,
): { classification: PageClassification; needsAi: boolean; isCandidateJobPage: boolean } {
  const { portal, form, semantic, confirmation } = inputs

  if (confirmation.failureDetected && inputs.submissionInteracted) {
    return { classification: 'APPLICATION_FAILURE', needsAi: false, isCandidateJobPage: true }
  }

  if (confirmation.strong && (portal.matched || inputs.submissionInteracted || confidence.jobIdentityConfidence >= 35)) {
    return { classification: 'APPLICATION_SUCCESS', needsAi: false, isCandidateJobPage: true }
  }

  const applicationChain =
    confidence.signals.recognizedPortal ||
    confidence.signals.jobTitle ||
    confidence.signals.jobDescription ||
    semantic.applyButtonsCount > 0 ||
    semantic.hasRequisitionText

  if (form.hasApplicationForm && form.wizard.isReviewStep && applicationChain) {
    return { classification: 'APPLICATION_REVIEW', needsAi: false, isCandidateJobPage: true }
  }

  if (form.hasApplicationForm && applicationChain) {
    return { classification: 'JOB_APPLICATION_FORM', needsAi: false, isCandidateJobPage: true }
  }

  if (semantic.isSearchResultsPage && portal.matched) {
    return { classification: 'JOB_SEARCH_RESULTS', needsAi: false, isCandidateJobPage: true }
  }

  // Unknown website heuristic: evaluate multiple independent job indicators
  const unknownIndicators = [
    confidence.signals.jobTitle,
    confidence.signals.jobDescription,
    semantic.applyButtonsCount > 0,
    semantic.matchedFormKeywords.length >= 2,
    semantic.hasRequisitionText,
    form.resume.detected,
    form.candidateFieldsPopulated >= 1,
  ].filter(Boolean).length

  if (
    (portal.matched && (confidence.signals.jobDescription || semantic.applyButtonsCount > 0)) ||
    unknownIndicators >= 3
  ) {
    const classification: PageClassification =
      confidence.signals.jobDescription || confidence.jobIdentityConfidence >= 55
        ? 'JOB_DETAILS'
        : 'JOB_LISTING'
    const needsAi = !portal.isKnownPortal && unknownIndicators === 3
    return { classification, needsAi, isCandidateJobPage: true }
  }

  // Ambiguous band: unknown website with 2 indicators or partial career signals -> invoke Ollama
  if (unknownIndicators === 2 || (portal.isCareerPath && confidence.jobIdentityConfidence >= 30)) {
    return { classification: 'UNKNOWN', needsAi: true, isCandidateJobPage: true }
  }

  return { classification: 'NOT_JOB_RELATED', needsAi: false, isCandidateJobPage: false }
}
