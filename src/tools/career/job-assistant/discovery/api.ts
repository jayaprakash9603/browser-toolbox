import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useBackendContext } from '@/features/backend/BackendContext'

// --- Legacy Types (preserved for backward compatibility) ---

export type ListingRow = {
  id: string
  source: string
  title: string
  company: string | null
  location: string | null
  url: string | null
  watchlisted: boolean
  posted_at: string | null
}

export type SavedSearchRow = {
  id: string
  name: string
  source: string
  query: string
  enabled: boolean
}

// --- AI Job Discovery Engine Types ---

export type SourceCatalogItem = {
  source_id: string
  display_name: string
  capability:
    | 'official_api'
    | 'public_feed'
    | 'public_page'
    | 'user_url'
    | 'browser_assisted'
    | 'unsupported'
  status: string
  configured: boolean
  supports_live_search: boolean
  requires_company_boards: boolean
  notes: string
  region_focus: string[]
}

export type SourcesStatusResponse = {
  sources: SourceCatalogItem[]
  live_count: number
  browser_assisted_count: number
  unconfigured_count: number
}

export type DiscoveryKpis = {
  jobs_discovered: number
  highly_relevant: number
  already_applied: number
  new_today: number
  strong_resume_matches: number
  saved_jobs: number
}

export type SearchProfile = {
  id: string
  name: string
  is_active: boolean
  resume_id: string | null
  current_title: string | null
  target_roles: string[]
  skills: string[]
  experience_years: number | null
  seniority_level: string | null
  preferred_locations: string[]
  work_modes: string[]
  employment_types: string[]
  min_salary: number | null
  salary_currency: string | null
  excluded_keywords: string[]
  excluded_companies: string[]
  posted_within_days: number | null
  enabled_sources: string[]
  feed_urls: string[]
  user_urls: string[]
  max_results_per_source: number
  country_code: string
  matching_weights: Record<string, number>
  search_frequency: string
  recurring_paused: boolean
  last_run_at: string | null
  next_run_at: string | null
  created_at: string
  updated_at: string
}

export type KeywordStrategy = {
  id?: string
  profile_id?: string | null
  primary_titles: string[]
  alternative_titles: string[]
  required_skills: string[]
  preferred_skills: string[]
  keyword_combinations: string[]
  boolean_queries: string[]
  excluded_keywords: string[]
  location_queries: string[]
  reasoning: string | null
  source_mode: string
  approved: boolean
  created_at?: string
  updated_at?: string
}

export type CompanyWatchlistItem = {
  id: string
  company_name: string
  normalized_name: string
  company_domain: string | null
  website_url: string | null
  careers_url: string | null
  ats_type: string | null
  board_token: string | null
  last_discovered_at: string | null
  last_status: string
}

export type SourceRunStatus = {
  id: string
  search_id: string
  source_id: string
  capability: string
  status: string
  attempts: number
  jobs_found: number
  from_cache: boolean
  duration_ms: number | null
  error_message: string | null
  started_at: string | null
  completed_at: string | null
}

export type SearchTask = {
  id: string
  search_profile_id: string | null
  resume_id: string | null
  resume_version_id: string | null
  trigger_kind: string
  priority: string
  search_status: string
  current_stage: string
  progress_percentage: number
  total_sources: number
  completed_sources: number
  failed_sources: number
  total_jobs_discovered: number
  jobs_deduplicated: number
  jobs_processed: number
  jobs_failed: number
  jobs_filtered: number
  jobs_matched: number
  jobs_already_applied: number
  cancel_requested: boolean
  started_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  keywords_snapshot: Record<string, unknown>
  sources_snapshot: string[]
  profile_snapshot: Record<string, unknown>
  error_summary: string | null
  source_runs: SourceRunStatus[]
  events?: Array<{
    id: string
    event_type: string
    message: string
    created_at: string
  }>
}

export type DiscoveredJob = {
  id: string
  source: string
  source_job_id: string
  source_capability: string
  job_title: string
  normalized_title: string
  company_name: string | null
  company_domain: string | null
  company_logo_url: string | null
  location: string | null
  work_mode: string | null
  employment_type: string | null
  experience_required: string | null
  experience_min_years: number | null
  experience_max_years: number | null
  salary_range: string | null
  salary_min: number | null
  salary_max: number | null
  salary_currency: string | null
  job_description: string | null
  ai_summary: string | null
  required_skills: string[]
  preferred_skills: string[]
  job_url: string | null
  canonical_url: string | null
  requisition_id: string | null
  posted_at: string | null
  first_seen_at: string
  last_verified_at: string
  availability_status: string
  content_hash: string
  data_origin: string
  provenance: Record<string, unknown>
}

export type MatchSummaryPayload = {
  job_match_score?: number
  match_band?: string
  dimension_scores?: Record<string, number | null>
  weights_used?: Record<string, number>
  unknown_dimensions?: string[]
  matching_skills?: string[]
  partial_skills?: string[]
  missing_skills?: string[]
  matching_experience?: string | null
  experience_gap?: string | null
  education_compatibility?: string
  location_compatibility?: string
  strengths?: string[]
  weaknesses?: string[]
  recommendations?: string[]
  evidence_map?: Array<{
    category: string
    requirement: string
    status: 'matched' | 'partial' | 'missing' | 'unknown'
    evidence?: string | null
  }>
}

export type AtsSummaryPayload = {
  job_match_score?: number
  required_keyword_coverage?: number
  preferred_keyword_coverage?: number
  experience_match?: number | null
  education_match?: number | null
  resume_readability?: number
  estimated_ats_compatibility?: number
  missing_keywords?: string[]
  formatting_risks?: Array<{ code: string; severity: string; message: string }>
  strengths?: string[]
  weaknesses?: string[]
  recommendations?: string[]
  disclaimer?: string
  formula_version?: string
}

export type DiscoveredJobResult = {
  result_id: string
  search_id: string
  discovered_job_id: string
  filter_status: 'MEETS_CRITERIA' | 'DOES_NOT_MEET' | 'INSUFFICIENT_INFO' | string
  filter_reasons: string[]
  match_status: string
  job_match_score: number | null
  match_band: string | null
  ats_compatibility_score: number | null
  required_keyword_coverage: number | null
  preferred_keyword_coverage: number | null
  matching_skills: string[]
  missing_skills: string[]
  match_summary: MatchSummaryPayload
  ats_summary: AtsSummaryPayload
  application_status:
    | 'NOT_APPLIED'
    | 'ALREADY_APPLIED'
    | 'POSSIBLY_APPLIED'
    | 'APPLICATION_IN_PROGRESS'
    | 'PREVIOUSLY_REJECTED'
    | 'APPLICATION_STATUS_UNKNOWN'
    | string
  matched_application_id: string | null
  matched_application_stage: string | null
  matched_applied_at: string | null
  application_match_reason: string | null
  is_saved: boolean
  is_dismissed: boolean
  analysis_origin: string
  created_at: string
  updated_at: string
  job: DiscoveredJob
}

export type JobsFilterParams = {
  search_id?: string | null
  filter_status?: string | null
  application_status?: string | null
  source?: string | null
  work_mode?: string | null
  min_match_score?: number | null
  saved_only?: boolean
  include_dismissed?: boolean
  q?: string
  sort_by?: string
  limit?: number
  offset?: number
}

export const ACTIVE_SEARCH_STATUSES = new Set([
  'QUEUED',
  'INITIALIZING',
  'DISCOVERING',
  'NORMALIZING',
  'DEDUPLICATING',
  'FILTERING',
  'ANALYZING',
  'MATCHING',
])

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

export function useDiscoveryRequest() {
  const { request } = useBackendContext()

  return async <T>(path: string, init?: { method?: string; json?: unknown }) => {
    const result = await request({
      path: `/api/v1/discovery${path}`,
      method: (init?.method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE') ?? 'GET',
      json: init?.json,
    })
    if (!result) throw new Error('Backend is not connected.')
    if (result.status >= 400) {
      throw new Error(problemDetail(result.body) ?? `Discovery request failed (${result.status})`)
    }
    if (result.status === 204) return null as T
    return parseBody(result.body) as T
  }
}

function buildQuery(params: JobsFilterParams): string {
  const qs = new URLSearchParams()
  if (params.search_id) qs.set('search_id', params.search_id)
  if (params.filter_status && params.filter_status !== 'all') qs.set('filter_status', params.filter_status)
  if (params.application_status && params.application_status !== 'all') {
    qs.set('application_status', params.application_status)
  }
  if (params.source && params.source !== 'all') qs.set('source', params.source)
  if (params.work_mode && params.work_mode !== 'all') qs.set('work_mode', params.work_mode)
  if (typeof params.min_match_score === 'number' && params.min_match_score > 0) {
    qs.set('min_match_score', String(params.min_match_score))
  }
  if (params.saved_only) qs.set('saved_only', 'true')
  if (params.include_dismissed) qs.set('include_dismissed', 'true')
  if (params.q?.trim()) qs.set('q', params.q.trim())
  if (params.sort_by) qs.set('sort_by', params.sort_by)
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.offset) qs.set('offset', String(params.offset))
  const s = qs.toString()
  return s ? `?${s}` : ''
}

// --- Legacy hooks ---

export function useDiscoveryListings() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'listings'],
    queryFn: () => discovery<ListingRow[]>('/listings'),
  })
}

export function useSavedSearches() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'saved-searches'],
    queryFn: () => discovery<SavedSearchRow[]>('/saved-searches'),
  })
}

export function useDiscoverySources() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'sources'],
    queryFn: () => discovery<{ sources: string[] }>('/sources'),
  })
}

export function useCreateSavedSearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; source: string; query: string }) =>
      discovery<SavedSearchRow>('/saved-searches', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery'] }),
  })
}

export function useRefreshSavedSearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      discovery<ListingRow[]>(`/saved-searches/${id}/refresh`, { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery'] }),
  })
}

export function useAddWatchlist() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (listingId: string) =>
      discovery<ListingRow>('/watchlist', { method: 'POST', json: { listing_id: listingId } }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery'] }),
  })
}

// --- Discovery Engine Hooks ---

export function useDiscoveryKpis() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'kpis'],
    queryFn: () => discovery<DiscoveryKpis>('/kpis'),
  })
}

export function useDiscoverySourcesStatus() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'sources-status'],
    queryFn: () => discovery<SourcesStatusResponse>('/sources/status'),
  })
}

export function useSearchProfiles() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'profiles'],
    queryFn: () => discovery<SearchProfile[]>('/profiles'),
  })
}

export function useCreateSearchProfile() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<SearchProfile> & { name: string }) =>
      discovery<SearchProfile>('/profiles', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'profiles'] }),
  })
}

export function useUpdateSearchProfile() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; patch: Partial<SearchProfile> }) =>
      discovery<SearchProfile>(`/profiles/${input.id}`, { method: 'PATCH', json: input.patch }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'profiles'] }),
  })
}

export function useDeleteSearchProfile() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => discovery<void>(`/profiles/${id}`, { method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'profiles'] }),
  })
}

export function useCreateProfileFromPrompt() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { prompt: string; save_profile?: boolean; generate_strategy?: boolean }) =>
      discovery<{ profile: SearchProfile; strategy: KeywordStrategy | null; source_mode: string }>(
        '/profiles/from-prompt',
        { method: 'POST', json: input },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery', 'profiles'] })
      void client.invalidateQueries({ queryKey: ['discovery', 'strategies'] })
    },
  })
}

export function useProfileStrategies(profileId: string | null) {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'strategies', profileId],
    queryFn: () => discovery<KeywordStrategy[]>(`/profiles/${profileId}/strategies`),
    enabled: Boolean(profileId),
  })
}

export function useGenerateKeywords() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      profile_id?: string | null
      resume_id?: string | null
      prompt?: string
      target_roles?: string[]
      skills?: string[]
      preferred_locations?: string[]
      work_modes?: string[]
      excluded_keywords?: string[]
      use_ai?: boolean
      save?: boolean
    }) => discovery<KeywordStrategy>('/keywords/generate', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'strategies'] }),
  })
}

export function useSaveKeywordStrategy() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { profileId: string; strategy: KeywordStrategy }) =>
      discovery<KeywordStrategy>(`/profiles/${input.profileId}/strategy`, {
        method: 'PUT',
        json: {
          strategy_id: input.strategy.id ?? null,
          primary_titles: input.strategy.primary_titles,
          alternative_titles: input.strategy.alternative_titles,
          required_skills: input.strategy.required_skills,
          preferred_skills: input.strategy.preferred_skills,
          keyword_combinations: input.strategy.keyword_combinations,
          boolean_queries: input.strategy.boolean_queries,
          excluded_keywords: input.strategy.excluded_keywords,
          location_queries: input.strategy.location_queries,
          reasoning: input.strategy.reasoning,
          approved: true,
        },
      }),
    onSuccess: (_data, vars) =>
      void client.invalidateQueries({ queryKey: ['discovery', 'strategies', vars.profileId] }),
  })
}

export function useStartDiscoverySearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      profile_id?: string | null
      strategy_id?: string | null
      resume_id?: string | null
      sources?: string[]
      keyword_overrides?: Partial<KeywordStrategy>
      profile_overrides?: Partial<SearchProfile>
    }) =>
      discovery<{ search_id: string; task: SearchTask }>('/search', {
        method: 'POST',
        json: input,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery', 'history'] })
    },
  })
}

export function useSearchTaskStatus(searchId: string | null) {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'search', searchId],
    queryFn: () => discovery<SearchTask>(`/search/${searchId}`),
    enabled: Boolean(searchId),
    // Automatic polling fallback while a search is actively running (supplements SSE)
    refetchInterval: (query) => {
      const status = query.state.data?.search_status
      return status && ACTIVE_SEARCH_STATUSES.has(status) ? 2500 : false
    },
  })
}

export function useCancelDiscoverySearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (searchId: string) =>
      discovery<SearchTask>(`/search/${searchId}/cancel`, { method: 'POST' }),
    onSuccess: (_data, searchId) => {
      void client.invalidateQueries({ queryKey: ['discovery', 'search', searchId] })
      void client.invalidateQueries({ queryKey: ['discovery', 'history'] })
    },
  })
}

export function useRetryDiscoverySearch() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (searchId: string) =>
      discovery<{ search_id: string; task: SearchTask }>(`/search/${searchId}/retry`, {
        method: 'POST',
      }),
    onSuccess: (_data, searchId) => {
      void client.invalidateQueries({ queryKey: ['discovery', 'search', searchId] })
      void client.invalidateQueries({ queryKey: ['discovery', 'history'] })
    },
  })
}

export function useDiscoveryHistory() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'history'],
    queryFn: () => discovery<SearchTask[]>('/history?limit=30'),
  })
}

export function useDeleteDiscoveryHistory() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (searchId: string) => discovery<void>(`/history/${searchId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery', 'history'] })
      void client.invalidateQueries({ queryKey: ['discovery', 'kpis'] })
    },
  })
}

export function useCompareSearches(searchA: string | null, searchB: string | null) {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'compare', searchA, searchB],
    queryFn: () =>
      discovery<{
        search_a: SearchTask
        search_b: SearchTask
        common_count: number
        new_in_b_count: number
        removed_from_a_count: number
        new_in_b: DiscoveredJobResult[]
        removed_from_a: DiscoveredJobResult[]
      }>(`/history/compare?search_a=${encodeURIComponent(searchA!)}&search_b=${encodeURIComponent(searchB!)}`),
    enabled: Boolean(searchA && searchB && searchA !== searchB),
  })
}

export function useCompanyWatchlist() {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'companies'],
    queryFn: () => discovery<CompanyWatchlistItem[]>('/companies/watchlist'),
  })
}

export function useUpsertCompanyWatchlist() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      company_name: string
      company_domain?: string
      website_url?: string
      careers_url?: string
      ats_type?: string
      board_token?: string
    }) => discovery<CompanyWatchlistItem>('/companies/watchlist', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'companies'] }),
  })
}

export function useDeleteCompanyWatchlist() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      discovery<void>(`/companies/watchlist/${id}`, { method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'companies'] }),
  })
}

export function useDiscoverCompanyCareers() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { company_name: string; domain_or_url: string; save_to_watchlist?: boolean }) =>
      discovery<{
        company_name: string
        company_domain: string | null
        careers_url: string | null
        ats_type: string | null
        board_token: string | null
        discovered_job_count: number
        notes: string
        watchlist_entry: CompanyWatchlistItem | null
      }>('/companies/discover-careers', { method: 'POST', json: input }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['discovery', 'companies'] }),
  })
}

export function useDiscoveredJobs(filters: JobsFilterParams) {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'jobs', filters],
    queryFn: () =>
      discovery<{ total: number; items: DiscoveredJobResult[] }>(`/jobs${buildQuery(filters)}`),
  })
}

export function useDiscoveredJobDetail(jobId: string | null) {
  const discovery = useDiscoveryRequest()
  return useQuery({
    queryKey: ['discovery', 'job', jobId],
    queryFn: () => discovery<DiscoveredJobResult>(`/jobs/${jobId}`),
    enabled: Boolean(jobId),
  })
}

export function useSaveDiscoveredJob() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { jobId: string; value: boolean }) =>
      discovery<{ saved: boolean; result: DiscoveredJobResult }>(
        `/jobs/${input.jobId}/save`,
        { method: 'POST', json: { value: input.value } },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery', 'jobs'] })
      void client.invalidateQueries({ queryKey: ['discovery', 'kpis'] })
    },
  })
}

export function useDismissDiscoveredJob() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { jobId: string; value: boolean }) =>
      discovery<{ dismissed: boolean; result: DiscoveredJobResult }>(
        `/jobs/${input.jobId}/dismiss`,
        { method: 'POST', json: { value: input.value } },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery', 'jobs'] })
      void client.invalidateQueries({ queryKey: ['discovery', 'kpis'] })
    },
  })
}

export function useTrackDiscoveredJob() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (jobId: string) =>
      discovery<{ application_id: string; status: string; result: DiscoveredJobResult | null }>(
        `/jobs/${jobId}/track`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useMarkDiscoveredJobApplied() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (jobId: string) =>
      discovery<{ application_id: string; status: string; result: DiscoveredJobResult | null }>(
        `/jobs/${jobId}/mark-applied`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery'] })
      void client.invalidateQueries({ queryKey: ['ja', 'applications'] })
      void client.invalidateQueries({ queryKey: ['ja', 'dashboard'] })
    },
  })
}

export function useVerifyDiscoveredJob() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (jobId: string) =>
      discovery<{ job: DiscoveredJob; availability_status: string; detail: string }>(
        `/jobs/${jobId}/verify`,
        { method: 'POST' },
      ),
    onSuccess: (_data, jobId) => {
      void client.invalidateQueries({ queryKey: ['discovery', 'job', jobId] })
      void client.invalidateQueries({ queryKey: ['discovery', 'jobs'] })
    },
  })
}

export function useIngestBrowserJobs() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      jobs: Array<{
        source: string
        job_title: string
        company_name: string
        job_url: string
        location?: string | null
        work_mode?: string | null
        job_description?: string | null
      }>
      resume_id?: string | null
    }) =>
      discovery<{ search_id: string; ingested_count: number; items: DiscoveredJobResult[] }>(
        '/ingest/browser',
        { method: 'POST', json: input },
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery'] })
    },
  })
}

export function useSyncDiscoveryApplications() {
  const discovery = useDiscoveryRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () =>
      discovery<{ updated: number; checked: number }>('/sync-applications', { method: 'POST' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['discovery'] })
    },
  })
}
