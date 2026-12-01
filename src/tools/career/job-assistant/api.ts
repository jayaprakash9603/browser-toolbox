import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import type { BackendUploadFile } from '@/core/backend'
import { sendMessage } from '@/core/messaging'
import { useBackendContext } from '@/features/backend/BackendContext'
import { subscribeBackendRealtime } from '@/features/backend/backendClient'

export type JobRow = {
  id: string
  title: string
  company_name: string | null
  company_id: string | null
  location: string | null
  work_mode?: string | null
  employment_type?: string | null
  experience_required?: string | null
  seniority?: string | null
  salary_range_text?: string | null
  source: string | null
  portal_name?: string | null
  url: string | null
  canonical_url?: string | null
  description_raw?: string | null
  job_summary?: string | null
  responsibilities?: string[]
  required_skills?: string[]
  preferred_skills?: string[]
  technical_skills?: string[]
  soft_skills?: string[]
  education_requirements?: string[]
  job_category?: string | null
  job_keywords?: string[]
  interview_prep_topics?: string[]
  ai_status?: string | null
  scrape_status?: string | null
  created_at: string
}

export type ApplicationRow = {
  id: string
  title: string | null
  company_name?: string | null
  status: string
  job_id: string | null
  company_id: string | null
  portal_name?: string | null
  job_url?: string | null
  application_url?: string | null
  applied_via?: string | null
  external_application_id?: string | null
  requisition_id?: string | null
  candidate_id?: string | null
  confirmation_reference?: string | null
  resume_uploaded?: boolean
  resume_filename?: string | null
  detection_confidence?: number | null
  portal_confidence?: number | null
  job_identity_confidence?: number | null
  intent_confidence?: number | null
  submission_confidence?: number | null
  email_confirmation_status?: string | null
  submission_status?: string | null
  detail_status?: string | null
  gmail_permalink?: string | null
  detection_evidence?: Record<string, unknown> | null
  confirmation_received_at?: string | null
  latest_email_summary?: string | null
  latest_email_at?: string | null
  manual_status_override?: boolean
  interview_stage?: string | null
  outcome?: string | null
  notes?: string | null
  job_location?: string | null
  work_mode?: string | null
  employment_type?: string | null
  experience_required?: string | null
  seniority?: string | null
  salary_range?: string | null
  required_skills?: string[]
  preferred_skills?: string[]
  job_summary?: string | null
  ai_status?: string | null
  applied_at: string | null
  created_at: string
  updated_at: string
}

export type ApplicationEventRow = {
  id: string
  application_id: string
  kind: string
  actor: string
  confidence?: number | null
  payload?: Record<string, unknown>
  created_at: string
}

export type InterviewRow = {
  id: string
  application_id: string
  kind: string
  scheduled_at?: string | null
  prep_notes?: string | null
  created_at: string
}

export type ApplicationDetail = ApplicationRow & {
  job: JobRow | null
  events: ApplicationEventRow[]
  interviews: InterviewRow[]
}

export type ApplicationTimelineItem = {
  source: string
  kind: string
  created_at: string
  stage?: string | null
  evidence?: Record<string, unknown>
  url?: string | null
  confidence?: number | null
  payload?: Record<string, unknown>
}

export type ApplicationTimeline = {
  application_id: string
  items: ApplicationTimelineItem[]
  sessions: Array<Record<string, unknown>>
}

export type ReviewCandidateRow = {
  id: string
  source: string
  review_state: string
  confidence: number | null
  application_id: string | null
  proposed: {
    reason?: string
    event_type?: string
    state?: string
    company_name?: string | null
    job_title?: string | null
    portal_name?: string | null
    job_url?: string | null
    application_url?: string | null
    external_application_id?: string | null
    requisition_id?: string | null
    confirmation_reference?: string | null
    resume_uploaded?: boolean
    resume_filename?: string | null
    suspected_duplicate_id?: string | null
    confidence?: Record<string, number>
  }
  created_at: string
}

export type EmailUpdateRow = {
  id: string
  account_id: string
  external_message_id: string
  thread_id?: string | null
  sender_name: string | null
  sender_email: string | null
  subject: string
  snippet: string
  received_at: string | null
  email_type: string
  suggested_status: string | null
  classification_confidence: number | null
  match_confidence: number | null
  match_state: string
  match_tier: string | null
  matched_application_id: string | null
  extracted_company: string | null
  extracted_role: string | null
  extracted_reference_id: string | null
  extracted_payload?: {
    interview_datetime?: string | null
    meeting_link?: string | null
    assessment_link?: string | null
    reasoning?: string | null
  }
  applied_to_application: boolean
  conflict_reason: string | null
  summary: string | null
  created_at: string
}

export type EmailAccountItem = {
  id: string
  address: string
  provider: string
  sync_enabled: boolean
  preferred_sync_hour_utc: number
  lookback_days: number
  notify_on_updates: boolean
  last_sync_at: string | null
  last_error: string | null
  consecutive_failures: number
}

export type EmailSyncLog = {
  id: string
  account_id: string
  trigger: string
  status: string
  messages_fetched: number
  messages_new: number
  job_emails_found: number
  applications_updated: number
  review_items_created: number
  conflicts_found: number
  error_message: string | null
  started_at: string
  finished_at: string | null
}

export type EmailSyncStatus = {
  gmail_configured: boolean
  accounts: EmailAccountItem[]
  checkpoints: Array<{
    account_id: string
    last_uid: string | null
    history_id: string | null
    last_status: string | null
    last_error: string | null
    last_sync_at: string | null
  }>
  message_counts: Record<string, number>
  pending_review_count: number
  recent_logs: EmailSyncLog[]
}

export type LiveTabContext = {
  tabId: number
  url: string
  state: string
  classification: string
  job: {
    jobTitle?: string | null
    companyName?: string | null
    portalName?: string | null
  }
  confidenceOverall: number
  submissionConfidence: number
  applicationId?: string | null
  reviewRequired?: boolean
  updatedAt: number
}

export type ResumeRow = {
  id: string
  label: string
  created_at: string
  parsed?: Record<string, unknown>
}

export type ResumeStructuredProfile = {
  full_name?: string | null
  email?: string | null
  phone?: string | null
  location?: string | null
  linkedin?: string | null
  github?: string | null
  career_summary?: string | null
  experience_years?: number | null
  technical_skills?: string[]
  soft_skills?: string[]
  skills?: string[]
  previous_roles?: string[]
  education?: string[]
  certifications?: string[]
  projects?: Array<{ title?: string; description?: string } | string>
  employment_history?: Array<string | { description?: string }>
  parse_confidence?: number
}

export type ResumeVersionItem = {
  id: string
  resume_id: string
  version_number: number
  parent_version_id: string | null
  original_filename: string | null
  mime_type: string | null
  file_size_bytes: number | null
  source_kind: string
  tailored_for_job_id: string | null
  is_active: boolean
  raw_text?: string
  structured_profile: ResumeStructuredProfile
  readability_report: {
    readability_score?: number
    word_count?: number
    page_count?: number
    table_count?: number
    image_count?: number
    is_scanned_pdf?: boolean
    formatting_risks?: Array<{ code: string; severity: string; message: string }>
  }
  created_at: string
}

export type DetailedResumeItem = {
  id: string
  label: string
  is_default: boolean
  parse_status: string
  source_filename: string | null
  mime_type: string | null
  active_version_id: string | null
  active_version: ResumeVersionItem | null
  versions_count?: number
  created_at: string
  updated_at: string
}

export type CandidateProfileFull = {
  display_name?: string | null
  headline?: string | null
  email?: string | null
  phone?: string | null
  location?: string | null
  linkedin_url?: string | null
  github_url?: string | null
  portfolio_url?: string | null
  work_authorization?: string | null
  notice_period_days?: number | null
  years_experience?: number | null
  remote_preference?: string | null
  willing_to_relocate?: boolean | null
  extra?: Record<string, unknown> | null
  skills: Array<{ name: string; category?: string | null; proficiency?: string | null }>
  experiences: Array<{
    company: string
    title: string
    location?: string | null
    started_on?: string | null
    ended_on?: string | null
    is_current?: boolean
    description?: string | null
  }>
  educations: Array<{
    institution?: string
    school?: string
    degree?: string | null
    field?: string | null
    start_year?: number | null
    end_year?: number | null
  }>
}

export type ResumeImprovementSuggestion = {
  id: string
  section: string
  original_text: string
  suggested_text: string
  rationale: string
  evidence_from_resume: string
  is_gap_only: boolean
  decision: 'pending' | 'accepted' | 'rejected'
}

export type ResumeImprovementProposal = {
  id: string
  resume_id: string
  resume_version_id: string
  job_ref_id: string
  status: string
  summary: string
  suggestions: ResumeImprovementSuggestion[]
  applied_version_id: string | null
  created_at: string
}

export type LiveDiscoveryProgress = {
  searchId: string
  status: string
  stage: string
  progressPercentage: number
  totalSources: number
  completedSources: number
  failedSources: number
  totalJobsDiscovered: number
  jobsDeduplicated: number
  jobsProcessed: number
  jobsFailed: number
  jobsMatched: number
  jobsAlreadyApplied: number
  message: string
}

export type AutofillMemory = {
  global: Record<string, string>
  pages: Record<string, unknown>
  source: string
}

export type Page<T> = {
  data: T[]
  page: { limit: number; next_cursor: string | null; has_more: boolean }
}

function parseBody(body: string): unknown {
  if (!body) return null
  try {
    return JSON.parse(body) as unknown
  } catch {
    return body
  }
}

function problemDetail(body: string): string | undefined {
  const parsed = parseBody(body)
  if (typeof parsed === 'object' && parsed && 'detail' in parsed) {
    return String((parsed as { detail?: string }).detail)
  }
  return undefined
}

export function useApiRequest(prefix: string) {
  const { request } = useBackendContext()

  return async <T>(
    path: string,
    init?: {
      method?: string
      json?: unknown
      uploadFile?: BackendUploadFile
      responseEncoding?: 'text' | 'base64'
    },
  ) => {
    const result = await request({
      path: `${prefix}${path}`,
      method: (init?.method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE') ?? 'GET',
      json: init?.json,
      uploadFile: init?.uploadFile,
      responseEncoding: init?.responseEncoding,
    })
    if (!result) throw new Error('Backend is not connected.')
    if (result.status >= 400) {
      throw new Error(problemDetail(result.body) ?? `Request failed (${result.status})`)
    }
    if (result.status === 204) return null as T
    if (init?.responseEncoding === 'base64') {
      return { base64: result.body, headers: result.headers } as T
    }
    return parseBody(result.body) as T
  }
}

export function useJaRequest() {
  return useApiRequest('/api/v1/ja')
}

export function useEmailRequest() {
  return useApiRequest('/api/v1/email')
}

export function useApplications() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'applications'],
    queryFn: () => ja<Page<ApplicationRow>>('/applications?limit=200'),
  })
}

export function useApplicationDetail(applicationId: string | null) {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'application', applicationId],
    queryFn: () => ja<ApplicationDetail>(`/applications/${applicationId}`),
    enabled: Boolean(applicationId),
  })
}

export function useApplicationTimeline(applicationId: string | null) {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'application-timeline', applicationId],
    queryFn: () => ja<ApplicationTimeline>(`/applications/${applicationId}/timeline`),
    enabled: Boolean(applicationId),
  })
}

export function useTransitionApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      ja<ApplicationRow>(`/applications/${input.id}/transition`, {
        method: 'POST',
        json: { status: input.status },
      }),
    onSuccess: (_data, vars) => {
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'application', vars.id] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useUpdateApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; patch: Record<string, unknown> }) =>
      ja<ApplicationRow>(`/applications/${input.id}`, {
        method: 'PATCH',
        json: input.patch,
      }),
    onSuccess: (_data, vars) => {
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'application', vars.id] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useDeleteApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ja<void>(`/applications/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useUndoApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ja<ApplicationRow>(`/applications/${id}/undo`, { method: 'POST' }),
    onSuccess: (_data, id) => {
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'application', id] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useReanalyzeJob() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { job_id: string; application_id?: string }) =>
      ja<Record<string, unknown>>('/analyze', {
        method: 'POST',
        json: { job_id: input.job_id },
      }),
    onSuccess: (_data, vars) => {
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      if (vars.application_id) {
        void client.invalidateQueries({ queryKey: ['ja', 'application', vars.application_id] })
      }
    },
  })
}

export function useScrapeJob() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { url: string; job_id?: string; application_id?: string }) =>
      ja<Record<string, unknown>>('/scrape', {
        method: 'POST',
        json: { url: input.url, job_id: input.job_id },
      }),
    onSuccess: (_data, vars) => {
      if (vars.application_id) {
        void client.invalidateQueries({ queryKey: ['ja', 'application', vars.application_id] })
      }
    },
  })
}

export function useQuickAddJob() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { title: string; company_name?: string; location?: string; url?: string }) =>
      ja<JobRow>('/jobs', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja'] }),
  })
}

export function useCreateApplication() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      title: string
      company_name?: string
      job_id?: string
      job_url?: string
      status?: string
    }) => ja<ApplicationRow>('/applications', { method: 'POST', json: input }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useReviewQueue() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'review-queue'],
    queryFn: () => ja<ReviewCandidateRow[]>('/review-queue?review_state=pending'),
  })
}

export function useResolveReviewItem() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      candidateId: string
      action: 'confirm' | 'merge' | 'dismiss'
      company_name?: string
      job_title?: string
      status?: string
      merge_application_id?: string
    }) =>
      ja<Record<string, unknown>>(`/review-queue/${input.candidateId}/resolve`, {
        method: 'POST',
        json: {
          action: input.action,
          company_name: input.company_name,
          job_title: input.job_title,
          status: input.status,
          merge_application_id: input.merge_application_id,
        },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'review-queue'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useEmailSyncStatus() {
  const email = useEmailRequest()
  return useQuery({
    queryKey: ['email', 'sync-status'],
    queryFn: () => email<EmailSyncStatus>('/sync-status'),
    retry: false,
    refetchOnWindowFocus: true,
  })
}

export function useEmailJobUpdates(applicationId?: string | null) {
  const email = useEmailRequest()
  const query = applicationId ? `?application_id=${encodeURIComponent(applicationId)}&limit=30` : '?limit=50'
  return useQuery({
    queryKey: ['email', 'job-updates', applicationId ?? 'all'],
    queryFn: () => email<EmailUpdateRow[]>(`/job-updates${query}`),
    enabled: applicationId === undefined || Boolean(applicationId),
    retry: false,
  })
}

export function useEmailReviewQueue() {
  const email = useEmailRequest()
  return useQuery({
    queryKey: ['email', 'review'],
    queryFn: () => email<EmailUpdateRow[]>('/review?limit=50'),
    retry: false,
  })
}

export function useResolveEmailReview() {
  const email = useEmailRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      messageId: string
      action: 'link_and_apply' | 'keep_manual' | 'dismiss'
      application_id?: string
      override_status?: string
    }) =>
      email<EmailUpdateRow>(`/review/${input.messageId}/resolve`, {
        method: 'POST',
        json: {
          action: input.action,
          application_id: input.application_id,
          override_status: input.override_status,
        },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['email'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useTriggerEmailSync() {
  const email = useEmailRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => email<Record<string, unknown>>('/sync', { method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['email'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useRematchEmails() {
  const email = useEmailRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => email<Record<string, unknown>>('/match', { method: 'POST', json: {} }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['email'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
    },
  })
}

export function useExportExcel() {
  return useMutation({
    mutationFn: async () => {
      const res = await sendMessage<{ downloadId: number; filename: string }>({
        type: 'JOB_ASSISTANT_EXPORT_EXCEL',
      })
      if (!res) throw new Error('Excel export did not return a response.')
      return res
    },
  })
}

export function useConnectGmail() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await sendMessage<{
        launched: boolean
        configured: boolean
        authUrl: string | null
        redirectUri?: string | null
      }>({
        type: 'JOB_ASSISTANT_GMAIL_CONNECT',
      })
      if (!res) throw new Error('Gmail OAuth did not return a response.')
      return res
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['email'] })
    },
  })
}

export function useAutofillProfile() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'profile', 'autofill-memory'],
    queryFn: () => ja<AutofillMemory>('/profile/autofill-memory'),
  })
}

export function useResumes() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'resumes'],
    queryFn: () => ja<Page<ResumeRow>>('/resumes?limit=50'),
  })
}

export function useSaveResume() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { label: string; summary?: string }) =>
      ja<ResumeRow>('/resumes', {
        method: 'POST',
        json: { label: input.label, parsed: input.summary ? { summary: input.summary } : {} },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'resumes'] })
      void client.invalidateQueries({ queryKey: ['ja', 'resumes-detailed'] })
    },
  })
}

export function useFullProfile() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'profile', 'full'],
    queryFn: () => ja<CandidateProfileFull>('/profile'),
  })
}

export function useUpdateFullProfile() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (payload: Partial<CandidateProfileFull>) =>
      ja<CandidateProfileFull>('/profile', { method: 'PUT', json: payload }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'profile'] })
    },
  })
}

export function useDetailedResumes() {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'resumes-detailed'],
    queryFn: () => ja<DetailedResumeItem[]>('/resumes/detailed'),
  })
}

export function useResumeVersions(resumeId: string | null) {
  const ja = useJaRequest()
  return useQuery({
    queryKey: ['ja', 'resume-versions', resumeId],
    queryFn: () => ja<ResumeVersionItem[]>(`/resumes/${resumeId}/versions`),
    enabled: Boolean(resumeId),
  })
}

export function useUploadResumeFile() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      file: File
      label?: string
      setDefault?: boolean
      useAi?: boolean
    }) => {
      const buf = await input.file.arrayBuffer()
      const bytes = new Uint8Array(buf)
      let bin = ''
      const chunk = 0x8000
      for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
      }
      const base64 = btoa(bin)
      return ja<DetailedResumeItem>('/resumes/upload', {
        method: 'POST',
        uploadFile: {
          fieldName: 'file',
          filename: input.file.name,
          mimeType: input.file.type || 'application/octet-stream',
          base64,
          fields: {
            label: input.label || input.file.name.replace(/\.[^.]+$/, ''),
            is_default: String(input.setDefault ?? true),
            run_ai: String(input.useAi ?? true),
          },
        },
      })
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'resumes'] })
      void client.invalidateQueries({ queryKey: ['ja', 'resumes-detailed'] })
    },
  })
}

export function usePatchResumeProfile() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { resumeId: string; patch: Partial<ResumeStructuredProfile> }) =>
      ja<DetailedResumeItem>(`/resumes/${input.resumeId}/profile`, {
        method: 'PATCH',
        json: input.patch,
      }),
    onSuccess: (_data, vars) => {
      void client.invalidateQueries({ queryKey: ['ja', 'resumes-detailed'] })
      void client.invalidateQueries({ queryKey: ['ja', 'resume-versions', vars.resumeId] })
    },
  })
}

export function useSetDefaultResume() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (resumeId: string) =>
      ja<DetailedResumeItem>(`/resumes/${resumeId}/default`, { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['ja', 'resumes-detailed'] }),
  })
}

export function useExportResumeVersion() {
  const ja = useJaRequest()
  return useMutation({
    mutationFn: async (input: {
      resumeId: string
      versionId: string
      format: 'docx' | 'md' | 'json'
      filenameBase?: string
    }) => {
      const res = await ja<{ base64: string; headers: Record<string, string> }>(
        `/resumes/${input.resumeId}/versions/${input.versionId}/export?format=${input.format}`,
        { method: 'GET', responseEncoding: 'base64' },
      )
      const binary = atob(res.base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
      const mime =
        input.format === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : input.format === 'md'
            ? 'text/markdown;charset=utf-8'
            : 'application/json;charset=utf-8'
      const blob = new Blob([bytes], { type: mime })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${input.filenameBase || 'resume'}.${input.format}`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      return { filename: a.download }
    },
  })
}

export function useMatchJobAgainstResume() {
  const ja = useJaRequest()
  return useMutation({
    mutationFn: (input: {
      jobId: string
      resumeId?: string | null
      jobPayload?: Record<string, unknown>
      useAiExplanation?: boolean
    }) =>
      ja<Record<string, unknown>>(`/resumes/match/${input.jobId}`, {
        method: 'POST',
        json: {
          resume_id: input.resumeId ?? null,
          job_payload: input.jobPayload ?? null,
          use_ai_explanation: input.useAiExplanation ?? true,
        },
      }),
  })
}

export function useAtsAnalysisForJob() {
  const ja = useJaRequest()
  return useMutation({
    mutationFn: (input: {
      jobId: string
      resumeId?: string | null
      jobPayload?: Record<string, unknown>
    }) =>
      ja<Record<string, unknown>>(`/resumes/ats-analysis/${input.jobId}`, {
        method: 'POST',
        json: {
          resume_id: input.resumeId ?? null,
          job_payload: input.jobPayload ?? null,
        },
      }),
  })
}

export function useGenerateResumeImprovements() {
  const ja = useJaRequest()
  return useMutation({
    mutationFn: (input: {
      jobId: string
      resumeId?: string | null
      jobPayload?: Record<string, unknown>
      useAi?: boolean
    }) =>
      ja<ResumeImprovementProposal>(`/resumes/improve/${input.jobId}`, {
        method: 'POST',
        json: {
          resume_id: input.resumeId ?? null,
          job_payload: input.jobPayload ?? null,
          use_ai: input.useAi ?? true,
        },
      }),
  })
}

export function useApplyResumeImprovements() {
  const ja = useJaRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      improvementId: string
      decisions: Array<{
        id: string
        decision: 'accepted' | 'rejected' | 'pending'
        edited_text?: string | null
      }>
      activateNewVersion?: boolean
    }) =>
      ja<{
        improvement_id: string
        status: string
        created_version: ResumeVersionItem | null
        original_version_preserved?: string
      }>(`/resumes/improve/${input.improvementId}/apply`, {
        method: 'POST',
        json: {
          decisions: input.decisions,
          activate_new_version: input.activateNewVersion ?? true,
        },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['ja', 'resumes-detailed'] })
      void client.invalidateQueries({ queryKey: ['ja', 'resume-versions'] })
    },
  })
}

/**
 * Live SSE + background detector tab-state subscription for real-time processing feedback
 * and automatic React Query cache invalidation.
 */
export function useLiveJobAssistantSync() {
  const client = useQueryClient()
  const [liveTab, setLiveTab] = useState<LiveTabContext | null>(null)
  const [activityLabel, setActivityLabel] = useState<string | null>(null)
  const [discoveryProgress, setDiscoveryProgress] = useState<LiveDiscoveryProgress | null>(null)

  useEffect(() => {
    let active = true

    const loadActiveTab = (): void => {
      void sendMessage<{ context: LiveTabContext | null }>({
        type: 'JOB_DETECTOR_GET_TAB_CONTEXT',
      }).then((res) => {
        if (active) setLiveTab(res?.context ?? null)
      })
    }

    const isActiveBrowserTab = (tabId: number): Promise<boolean> => {
      if (typeof chrome === 'undefined' || !chrome.tabs?.query) return Promise.resolve(true)
      return new Promise((resolve) => {
        chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
          resolve(tabs[0]?.id === tabId)
        })
      })
    }

    loadActiveTab()

    const onRuntimeMessage = (message: unknown) => {
      if (typeof message !== 'object' || message === null) return false
      const msg = message as { type?: string; context?: LiveTabContext }
      if (msg.type === 'JOB_DETECTOR_TAB_UPDATE' && msg.context) {
        void isActiveBrowserTab(msg.context.tabId).then((isActive) => {
          if (active && isActive) setLiveTab(msg.context ?? null)
        })
      }
      return false
    }

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(onRuntimeMessage)
    }
    chrome.tabs?.onActivated?.addListener(loadActiveTab)
    const onTabUpdated = (_tabId: number, info: { status?: string }) => {
      if (info.status === 'complete') loadActiveTab()
    }
    chrome.tabs?.onUpdated?.addListener(onTabUpdated)

    let clearTimer: number | undefined
    const setTransientActivity = (label: string, ms = 3500) => {
      setActivityLabel(label)
      if (clearTimer) window.clearTimeout(clearTimer)
      clearTimer = window.setTimeout(() => setActivityLabel(null), ms)
    }

    const unsubscribeSse = subscribeBackendRealtime(({ event, data }) => {
      if (event === 'email.sync.started') {
        setActivityLabel('Syncing mailbox…')
      } else if (event === 'email.sync.completed') {
        setTransientActivity('Email sync updated')
        void client.invalidateQueries({ queryKey: ['email'] })
        void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
        void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
        void client.invalidateQueries({ queryKey: ['discovery'] })
      } else if (event === 'email.sync.failed') {
        setTransientActivity('Email sync encountered an error', 5000)
        void client.invalidateQueries({ queryKey: ['email'] })
      } else if (event === 'email.account.connected') {
        setTransientActivity('Gmail connected')
        void client.invalidateQueries({ queryKey: ['email'] })
      } else if (event === 'ja.application.updated') {
        setTransientActivity('Application updated')
        void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
        void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
        void client.invalidateQueries({ queryKey: ['discovery'] })
      } else if (event === 'ja.job.analyzed') {
        setTransientActivity('AI job analysis complete')
        void client.invalidateQueries({ queryKey: ['ja'] })
      } else if (event === 'ja.review.created') {
        setTransientActivity('New item in Review Queue')
        void client.invalidateQueries({ queryKey: ['ja', 'review-queue'] })
      } else if (event === 'discovery.search.progress') {
        const p = data as LiveDiscoveryProgress | null
        if (p && p.searchId) {
          setDiscoveryProgress(p)
          setActivityLabel(p.message || `Discovering jobs (${p.progressPercentage}%)…`)
          void client.invalidateQueries({ queryKey: ['discovery', 'search', p.searchId] })
        }
      } else if (event === 'discovery.search.completed') {
        const p = data as LiveDiscoveryProgress | null
        if (p && p.searchId) setDiscoveryProgress(p)
        setTransientActivity('Job discovery search complete')
        void client.invalidateQueries({ queryKey: ['discovery'] })
      } else if (event === 'discovery.search.failed') {
        const p = data as LiveDiscoveryProgress | null
        if (p && p.searchId) setDiscoveryProgress(p)
        setTransientActivity('Job discovery encountered errors', 5000)
        void client.invalidateQueries({ queryKey: ['discovery'] })
      } else if (event === 'discovery.application_synced') {
        const count = Number((data as { updatedCount?: number } | null)?.updatedCount ?? 0)
        setTransientActivity(
          count > 0 ? `Discovery synced · ${count} job(s) updated` : 'Discovery status synced',
        )
        void client.invalidateQueries({ queryKey: ['discovery'] })
      }
    })

    return () => {
      active = false
      if (clearTimer) window.clearTimeout(clearTimer)
      unsubscribeSse()
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.removeListener(onRuntimeMessage)
      }
      chrome.tabs?.onActivated?.removeListener(loadActiveTab)
      chrome.tabs?.onUpdated?.removeListener(onTabUpdated)
    }
  }, [client])

  return { liveTab, activityLabel, discoveryProgress }
}
