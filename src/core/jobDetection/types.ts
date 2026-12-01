export type PageClassification =
  | 'JOB_LISTING'
  | 'JOB_DETAILS'
  | 'JOB_APPLICATION_FORM'
  | 'APPLICATION_REVIEW'
  | 'APPLICATION_SUCCESS'
  | 'APPLICATION_FAILURE'
  | 'JOB_SEARCH_RESULTS'
  | 'NOT_JOB_RELATED'
  | 'UNKNOWN'

export type ApplicationProgressState =
  | 'IDLE'
  | 'VIEWING_JOB'
  | 'APPLICATION_STARTED'
  | 'FORM_IN_PROGRESS'
  | 'RESUME_UPLOADED'
  | 'FORM_COMPLETED'
  | 'SUBMISSION_ATTEMPTED'
  | 'APPLICATION_SUBMITTED'
  | 'CONFIRMATION_PENDING'
  | 'CONFIRMED'
  | 'APPLICATION_FAILURE'

export type FieldCategory =
  | 'personal'
  | 'professional'
  | 'education'
  | 'resume'
  | 'cover_letter'
  | 'eligibility'
  | 'application_question'
  | 'other'

export type ButtonIntent = 'OPEN_APPLY' | 'NEXT_STEP' | 'REVIEW_STEP' | 'FINAL_SUBMIT' | 'NONE'

export type WorkMode = 'remote' | 'hybrid' | 'onsite'

export interface PortalPattern {
  id: string
  name: string
  hostPattern: string
  pathPattern?: string
  ats?: boolean
  enabled?: boolean
}

export interface ConfidenceWeights {
  recognizedPortal: number
  jobTitle: number
  companyName: number
  jobDescription: number
  applicationForm: number
  candidateFieldsPopulated: number
  resumeUploaded: number
  applicationQuestionsCompleted: number
  submissionButtonInteracted: number
  confirmationMessage: number
}

export const DEFAULT_CONFIDENCE_WEIGHTS: ConfidenceWeights = {
  recognizedPortal: 10,
  jobTitle: 10,
  companyName: 10,
  jobDescription: 10,
  applicationForm: 15,
  candidateFieldsPopulated: 10,
  resumeUploaded: 15,
  applicationQuestionsCompleted: 5,
  submissionButtonInteracted: 5,
  confirmationMessage: 10,
}

export interface DetectionSettings {
  enabled: boolean
  showInPageIndicator: boolean
  promptOnWeakSignal: boolean
  desktopNotifications: boolean
  aiClassificationEnabled: boolean
  customPortals: PortalPattern[]
  blockedDomains: string[]
  weights: ConfidenceWeights
}

export const DEFAULT_DETECTION_SETTINGS: DetectionSettings = {
  enabled: true,
  showInPageIndicator: true,
  promptOnWeakSignal: true,
  desktopNotifications: true,
  aiClassificationEnabled: true,
  customPortals: [],
  blockedDomains: [],
  weights: { ...DEFAULT_CONFIDENCE_WEIGHTS },
}

export interface PortalMatchResult {
  matched: boolean
  portalId: string | null
  portalName: string | null
  isKnownPortal: boolean
  isAts: boolean
  isCareerPath: boolean
  hasJobQueryHint: boolean
  embeddedAtsFrame: string | null
  canonicalUrl: string
  score: number
}

/**
 * Privacy-safe metadata describing a form field. Personal values, passwords,
 * OTPs, payment numbers, and government IDs are NEVER stored here.
 */
export interface FieldMetadata {
  key: string
  category: FieldCategory
  fieldType: string
  label: string
  required: boolean
  populated: boolean
  selected?: boolean
  hasFile?: boolean
  fileName?: string
  fileExtension?: string
}

export interface ResumeUploadMetadata {
  detected: boolean
  uploaded: boolean
  fileName: string | null
  fileType: string | null
  status: 'none' | 'input_present' | 'selected' | 'uploaded'
}

export interface WizardStepInfo {
  isMultiStep: boolean
  currentStep: number | null
  totalSteps: number | null
  isReviewStep: boolean
  isFinalStep: boolean
}

export interface FormAnalysisResult {
  hasApplicationForm: boolean
  formCount: number
  fields: FieldMetadata[]
  totalFields: number
  populatedFields: number
  requiredFields: number
  requiredPopulated: number
  candidateFieldsPopulated: number
  applicationQuestionsCompleted: number
  categoriesPopulated: FieldCategory[]
  resume: ResumeUploadMetadata
  coverLetterUploaded: boolean
  wizard: WizardStepInfo
  hasValidationErrors: boolean
  validationErrorSummary: string | null
  hasCaptcha: boolean
}

export interface ExtractedJobData {
  jobTitle: string | null
  companyName: string | null
  companyDomain: string | null
  jobLocation: string | null
  employmentType: string | null
  workMode: WorkMode | null
  experienceRequired: string | null
  salaryRange: string | null
  jobDescription: string | null
  jobId: string | null
  requisitionId: string | null
  originalJobUrl: string | null
  applicationUrl: string
  canonicalUrl: string
  portalName: string | null
  sourceStrategy: 'json_ld' | 'portal_dom' | 'microdata' | 'heuristic' | 'none'
  /** Phase 3 detail fields. Every value is null/empty unless the page states it. */
  details?: JobDetailFields
}

export interface ExtractedIdentifiers {
  applicationId: string | null
  candidateId: string | null
  submissionId: string | null
  referenceNumber: string | null
  requisitionId: string | null
  jobId: string | null
}

export interface ConfirmationSignals {
  detected: boolean
  strong: boolean
  matchedPhrases: string[]
  surface: 'none' | 'url' | 'modal' | 'toast' | 'inline' | 'button_flip' | 'heading'
  failureDetected: boolean
  failureReason: string | null
  identifiers: ExtractedIdentifiers
}

export interface SemanticSignals {
  applyButtonsCount: number
  submitButtonsCount: number
  matchedApplyKeywords: string[]
  matchedFormKeywords: string[]
  hasJobDescriptionSection: boolean
  hasRequisitionText: boolean
  isSearchResultsPage: boolean
}

export interface ConfidenceBreakdown {
  overallScore: number
  band: 'low' | 'potential' | 'in_progress' | 'submission_likely' | 'strong_submission'
  portalConfidence: number
  jobIdentityConfidence: number
  intentConfidence: number
  submissionConfidence: number
  signals: Record<keyof ConfidenceWeights, boolean>
  weightedPoints: Record<keyof ConfidenceWeights, number>
}

export interface PageAnalysisSnapshot {
  url: string
  pageTitle: string
  portal: PortalMatchResult
  job: ExtractedJobData
  form: FormAnalysisResult
  semantic: SemanticSignals
  confirmation: ConfirmationSignals
  classification: PageClassification
  confidence: ConfidenceBreakdown
  needsAiClassification: boolean
  isCandidateJobPage: boolean
  /**
   * Advisory page-type result (portal / listing / detail scores, negative penalties,
   * popup action). Additive: `classification` above is unchanged by it.
   */
  pageDetection?: import('./pageDetector').PageDetectionResult
}

export interface SubmissionAttemptContext {
  timestamp: number
  buttonText: string
  buttonIntent: ButtonIntent
  formUrl: string
  formPopulatedCount: number
  resumeUploaded: boolean
}

export interface ApplicationSessionState {
  sessionId: string
  tabId?: number
  state: ApplicationProgressState
  startedAt: number | null
  submittedAt: number | null
  confirmedAt: number | null
  lastUpdatedAt: number
  job: ExtractedJobData
  portalName: string | null
  maxPopulatedFields: number
  maxCandidateFields: number
  resumeUploaded: boolean
  resumeFileName: string | null
  resumeFileType: string | null
  applicationQuestionsCompleted: number
  stepsVisited: number
  submissionAttempt: SubmissionAttemptContext | null
  confirmation: ConfirmationSignals
  confidence: ConfidenceBreakdown
  classification: PageClassification
  emittedEvents: string[]
}

export interface NormalizedBrowserEvent {
  idempotencyKey: string
  sessionId: string
  eventType:
    | 'JOB_VIEWED'
    | 'APPLICATION_STARTED'
    | 'FORM_IN_PROGRESS'
    | 'RESUME_UPLOADED'
    | 'FORM_COMPLETED'
    | 'SUBMISSION_ATTEMPTED'
    | 'APPLICATION_SUBMITTED'
    | 'CONFIRMATION_DETECTED'
    | 'SUBMISSION_FAILED'
    | 'USER_CONFIRMED_SAVE'
  state: ApplicationProgressState
  classification: PageClassification
  timestamp: string
  job: ExtractedJobData
  identifiers: ExtractedIdentifiers
  formSummary: {
    totalFields: number
    populatedFields: number
    requiredFields: number
    requiredPopulated: number
    candidateFieldsPopulated: number
    applicationQuestionsCompleted: number
    categoriesPopulated: FieldCategory[]
    isMultiStep: boolean
    stepsVisited: number
    resumeUploaded: boolean
    resumeFileName: string | null
    resumeFileType: string | null
    coverLetterUploaded: boolean
  }
  submission: {
    buttonText: string | null
    confirmationSurface: ConfirmationSignals['surface']
    matchedPhrases: string[]
    failureReason: string | null
  }
  confidence: ConfidenceBreakdown
  fieldMetadata: FieldMetadata[]
}

export interface SanitizedAiPagePayload {
  url: string
  host: string
  path: string
  pageTitle: string
  portalHint: string | null
  headings: string[]
  buttonLabels: string[]
  fieldLabels: Array<{ category: FieldCategory; label: string; fieldType: string; required: boolean; populated: boolean }>
  snippet: string
  deterministicClassification: PageClassification
  deterministicScores: {
    portal: number
    jobIdentity: number
    intent: number
    submission: number
  }
}

/** Module 5.5 fields. Never invented: a missing value is null (or an empty list). */
export interface JobDetailFields {
  department: string | null
  team: string | null
  seniority: string | null
  experienceMin: number | null
  experienceMax: number | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string | null
  salaryPeriod: 'year' | 'month' | 'hour' | null
  postedDate: string | null
  closingDate: string | null
  benefits: string[]
  requiredSkills: string[]
  educationRequirements: string | null
  certifications: string[]
  hiringManager: string | null
  openings: number | null
  /** Where the company name came from, so weak guesses can be shown as such. */
  companySource: 'structured' | 'dom' | 'label' | 'title' | 'og' | 'host' | null
  /** False when structured data's title does not appear in the visible page. */
  structuredTitleValidated: boolean | null
  /** Fields filled by the AI fallback after grounding checks. */
  aiAssistedFields: Array<'jobTitle' | 'companyName' | 'requiredSkills'>
}
