import {
  BookmarkCheckIcon,
  BookmarkIcon,
  BriefcaseIcon,
  Building2Icon,
  CheckCircle2Icon,
  CompassIcon,
  ExternalLinkIcon,
  EyeOffIcon,
  FilterIcon,
  HistoryIcon,
  InfoIcon,
  Loader2Icon,
  MapPinIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  Wand2Icon,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { Switch } from '@/shared/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'

import { type LiveDiscoveryProgress, useDetailedResumes } from '../api'
import { JA_CARD_CLASSES, JA_PANEL_PADDING } from '../layout/tokens'
import { ResumeImprovementDialog } from '../resume/ResumeImprovementDialog'
import {
  type DiscoveredJobResult,
  type KeywordStrategy,
  type SearchProfile,
  type SearchTask,
  type SourceCatalogItem,
  useCancelDiscoverySearch,
  useCreateProfileFromPrompt,
  useCreateSearchProfile,
  useDeleteSearchProfile,
  useDiscoveredJobs,
  useDiscoveryKpis,
  useDiscoverySourcesStatus,
  useDismissDiscoveredJob,
  useGenerateKeywords,
  useMarkDiscoveredJobApplied,
  useProfileStrategies,
  useRetryDiscoverySearch,
  useSaveDiscoveredJob,
  useSaveKeywordStrategy,
  useSearchProfiles,
  useSearchTaskStatus,
  useStartDiscoverySearch,
  useSyncDiscoveryApplications,
  useTrackDiscoveredJob,
  useUpdateSearchProfile,
} from './api'
import { applicationBadgeMeta } from './badges'
import { CompanyWatchlistPanel } from './CompanyWatchlistPanel'
import { DiscoveredJobDetailDrawer } from './DiscoveredJobDetailDrawer'
import { KeywordStrategyEditor } from './KeywordStrategyEditor'
import { SearchHistoryPanel } from './SearchHistoryPanel'
import { SearchProgressBanner } from './SearchProgressBanner'

const EMPTY_STRATEGY: KeywordStrategy = {
  primary_titles: [],
  alternative_titles: [],
  required_skills: [],
  preferred_skills: [],
  keyword_combinations: [],
  boolean_queries: [],
  excluded_keywords: [],
  location_queries: [],
  reasoning: null,
  source_mode: 'deterministic',
  approved: false,
}

function capabilityBadge(source: SourceCatalogItem) {
  if (source.capability === 'browser_assisted') {
    return (
      <Badge variant="outline" className="h-4 border-amber-500/40 px-1 text-xs text-amber-700 dark:text-amber-300">
        Browser-Assisted
      </Badge>
    )
  }
  if (!source.configured) {
    return (
      <Badge variant="outline" className="h-4 px-1 text-xs text-muted-foreground">
        API Key Optional
      </Badge>
    )
  }
  if (source.capability === 'official_api') {
    return (
      <Badge variant="secondary" className="h-4 bg-emerald-500/15 px-1 text-xs text-emerald-700 dark:text-emerald-300">
        Live API
      </Badge>
    )
  }
  return (
    <Badge variant="secondary" className="h-4 bg-blue-500/15 px-1 text-xs text-blue-700 dark:text-blue-300">
      Public Feed
    </Badge>
  )
}

function matchPillColor(score: number | null): string {
  if (typeof score !== 'number') return 'bg-muted text-muted-foreground'
  if (score >= 78) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (score >= 58) return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
}

export function DiscoveryFeedPanel({
  liveProgress = null,
  onSelectApplication,
}: {
  liveProgress?: LiveDiscoveryProgress | null
  onSelectApplication?: (applicationId: string) => void
}) {
  const kpis = useDiscoveryKpis()
  const sourcesStatus = useDiscoverySourcesStatus()
  const profilesQuery = useSearchProfiles()
  const resumesQuery = useDetailedResumes()

  const createFromPrompt = useCreateProfileFromPrompt()
  const createProfile = useCreateSearchProfile()
  const updateProfile = useUpdateSearchProfile()
  const deleteProfile = useDeleteSearchProfile()
  const generateKeywords = useGenerateKeywords()
  const saveStrategy = useSaveKeywordStrategy()
  const startSearch = useStartDiscoverySearch()
  const cancelSearch = useCancelDiscoverySearch()
  const retrySearch = useRetryDiscoverySearch()
  const syncApplications = useSyncDiscoveryApplications()
  const saveJob = useSaveDiscoveredJob()
  const dismissJob = useDismissDiscoveredJob()
  const trackJob = useTrackDiscoveredJob()
  const markApplied = useMarkDiscoveredJobApplied()

  const [subTab, setSubTab] = useState<'discover' | 'profiles' | 'sources' | 'history'>('discover')
  const [promptInput, setPromptInput] = useState('')
  const [selectedProfileId, setSelectedProfileId] = useState<string>('')
  const [selectedResumeId, setSelectedResumeId] = useState<string>('default')
  const [selectedSources, setSelectedSources] = useState<string[]>([
    'remotive',
    'arbeitnow',
    'greenhouse',
    'lever',
    'ashby',
    'smartrecruiters',
  ])
  const [activeSearchId, setActiveSearchId] = useState<string | null>(null)
  const [filterSearchId, setFilterSearchId] = useState<string | null>(null)
  const [draftStrategy, setDraftStrategy] = useState<KeywordStrategy | null>(null)
  const [bannerMsg, setBannerMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [appStatusFilter, setAppStatusFilter] = useState('all')
  const [workModeFilter, setWorkModeFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [minMatchScore, setMinMatchScore] = useState('0')
  const [savedOnly, setSavedOnly] = useState(false)
  const [sortBy, setSortBy] = useState('match_score')

  // Detail & Tailor modals
  const [detailItem, setDetailItem] = useState<DiscoveredJobResult | null>(null)
  const [tailorItem, setTailorItem] = useState<DiscoveredJobResult | null>(null)

  // Quick Profile Editor form
  const [profName, setProfName] = useState('')
  const [profRoles, setProfRoles] = useState('')
  const [profSkills, setProfSkills] = useState('')
  const [profLocations, setProfLocations] = useState('')
  const [profWorkModes, setProfWorkModes] = useState('remote, hybrid')
  const [profExcluded, setProfExcluded] = useState('')
  const [profMinSalary, setProfMinSalary] = useState('')
  const [profPostedDays, setProfPostedDays] = useState('30')
  const [profFrequency, setProfFrequency] = useState('manual')
  const [profFeedUrls, setProfFeedUrls] = useState('')
  const [profUserUrls, setProfUserUrls] = useState('')

  const profiles = useMemo(() => profilesQuery.data ?? [], [profilesQuery.data])
  const activeProfile: SearchProfile | null = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null,
    [profiles, selectedProfileId],
  )
  const strategiesQuery = useProfileStrategies(activeProfile?.id ?? null)
  const effectiveStrategy = draftStrategy ?? strategiesQuery.data?.[0] ?? EMPTY_STRATEGY

  const activeTaskQuery = useSearchTaskStatus(activeSearchId)
  const jobsQuery = useDiscoveredJobs({
    search_id: filterSearchId,
    filter_status: filterStatus,
    application_status: appStatusFilter,
    work_mode: workModeFilter,
    source: sourceFilter,
    min_match_score: Number(minMatchScore) > 0 ? Number(minMatchScore) : null,
    saved_only: savedOnly,
    q: searchQuery,
    sort_by: sortBy,
    limit: 60,
  })

  const notify = (msg: string) => {
    setErrorMsg(null)
    setBannerMsg(msg)
    window.setTimeout(() => setBannerMsg(null), 4000)
  }

  const loadProfileIntoEditor = (p: SearchProfile) => {
    setSelectedProfileId(p.id)
    setDraftStrategy(null)
    setProfName(p.name)
    setProfRoles(p.target_roles.join(', '))
    setProfSkills(p.skills.join(', '))
    setProfLocations(p.preferred_locations.join(', '))
    setProfWorkModes(p.work_modes.join(', '))
    setProfExcluded(p.excluded_keywords.join(', '))
    setProfMinSalary(p.min_salary ? String(p.min_salary) : '')
    setProfPostedDays(p.posted_within_days ? String(p.posted_within_days) : '')
    setProfFrequency(p.search_frequency || 'manual')
    setProfFeedUrls((p.feed_urls ?? []).join('\n'))
    setProfUserUrls((p.user_urls ?? []).join('\n'))
    if (p.enabled_sources?.length) {
      setSelectedSources(p.enabled_sources)
    }
  }

  const handlePromptAssist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!promptInput.trim()) return
    setErrorMsg(null)
    try {
      const res = await createFromPrompt.mutateAsync({
        prompt: promptInput.trim(),
        save_profile: true,
        generate_strategy: true,
      })
      loadProfileIntoEditor(res.profile)
      if (res.strategy) setDraftStrategy(res.strategy)
      setPromptInput('')
      notify(`Created profile "${res.profile.name}" & expanded keywords`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not interpret search prompt')
    }
  }

  const handleGenerateKeywords = async () => {
    setErrorMsg(null)
    try {
      const generated = await generateKeywords.mutateAsync({
        profile_id: activeProfile?.id ?? null,
        resume_id: selectedResumeId === 'default' ? null : selectedResumeId,
        target_roles: activeProfile?.target_roles ?? [],
        skills: activeProfile?.skills ?? [],
        preferred_locations: activeProfile?.preferred_locations ?? [],
        work_modes: activeProfile?.work_modes ?? [],
        excluded_keywords: activeProfile?.excluded_keywords ?? [],
        use_ai: true,
        save: Boolean(activeProfile?.id),
      })
      setDraftStrategy(generated)
      notify(`Expanded keywords (${generated.source_mode})`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Keyword expansion failed')
    }
  }

  const handleStartSearch = async (overrideProfileId?: string | null) => {
    setErrorMsg(null)
    const liveSources = selectedSources.filter((id) => {
      const meta = sourcesStatus.data?.sources.find((s) => s.source_id === id)
      return !meta || meta.supports_live_search
    })
    try {
      const res = await startSearch.mutateAsync({
        profile_id: overrideProfileId ?? activeProfile?.id ?? null,
        resume_id: selectedResumeId === 'default' ? null : selectedResumeId,
        sources: liveSources.length > 0 ? liveSources : ['remotive', 'arbeitnow'],
        keyword_overrides:
          effectiveStrategy.primary_titles.length > 0 || effectiveStrategy.required_skills.length > 0
            ? effectiveStrategy
            : undefined,
      })
      setActiveSearchId(res.search_id)
      setFilterSearchId(null)
      notify('Async discovery search started — progress streams live')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start discovery search')
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    const splitCsv = (v: string) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    const splitLines = (v: string) =>
      v
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    const payload: Partial<SearchProfile> & { name: string } = {
      name: profName.trim() || 'Custom Search Profile',
      target_roles: splitCsv(profRoles),
      skills: splitCsv(profSkills),
      preferred_locations: splitCsv(profLocations),
      work_modes: splitCsv(profWorkModes),
      excluded_keywords: splitCsv(profExcluded),
      min_salary: profMinSalary.trim() ? Number(profMinSalary) : null,
      posted_within_days: profPostedDays.trim() ? Number(profPostedDays) : null,
      search_frequency: profFrequency,
      enabled_sources: selectedSources,
      feed_urls: splitLines(profFeedUrls),
      user_urls: splitLines(profUserUrls),
      resume_id: selectedResumeId === 'default' ? null : selectedResumeId,
    }
    try {
      if (activeProfile && profName.trim() === activeProfile.name) {
        await updateProfile.mutateAsync({ id: activeProfile.id, patch: payload })
        notify(`Updated profile "${payload.name}"`)
      } else {
        const created = await createProfile.mutateAsync(payload)
        setSelectedProfileId(created.id)
        notify(`Created profile "${created.name}"`)
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save search profile')
    }
  }

  const toggleSource = (sourceId: string) => {
    setSelectedSources((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId],
    )
  }

  const allSources = sourcesStatus.data?.sources ?? []
  const liveSearchableSources = allSources.filter((s) => s.supports_live_search)
  const browserAssistedSources = allSources.filter((s) => s.capability === 'browser_assisted')
  const jobs = jobsQuery.data?.items ?? []
  const totalJobs = jobsQuery.data?.total ?? 0
  const resumes = resumesQuery.data ?? []

  const kpiCards = [
    { label: 'Discovered', value: kpis.data?.jobs_discovered ?? 0, accent: 'text-foreground' },
    { label: 'Relevant', value: kpis.data?.highly_relevant ?? 0, accent: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Strong Match', value: kpis.data?.strong_resume_matches ?? 0, accent: 'text-blue-600 dark:text-blue-400' },
    { label: 'Already Applied', value: kpis.data?.already_applied ?? 0, accent: 'text-amber-600 dark:text-amber-400' },
  ]
  const extraKpis = [
    { label: 'New today', value: kpis.data?.new_today ?? 0 },
    { label: 'Saved', value: kpis.data?.saved_jobs ?? 0 },
  ]

  return (
    <div className={`mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col gap-4 overflow-y-auto ${JA_PANEL_PADDING}`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div key={card.label} className={`${JA_CARD_CLASSES} px-4 py-3`}>
            <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
            <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${card.accent}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        {extraKpis.map((card) => (
          <span key={card.label} className="rounded-full border border-border bg-card px-2.5 py-1 tabular-nums">
            {card.label} {card.value}
          </span>
        ))}
      </div>

      {/* AI Natural-Language Search Assistant */}
      <form
        onSubmit={(e) => void handlePromptAssist(e)}
        className={`${JA_CARD_CLASSES} flex flex-wrap items-center gap-2 border-primary/25 bg-primary/[0.03] p-3`}
      >
        <Wand2Icon className="size-4 shrink-0 text-primary" aria-hidden />
        <Input
          className="h-8 min-w-[200px] flex-1 bg-background text-xs"
          placeholder='Ask AI: "Find remote senior Python backend roles in Bengaluru or Remote, 4+ yrs, no internships"'
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
        />
        <Button
          type="submit"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          disabled={createFromPrompt.isPending || !promptInput.trim()}
        >
          {createFromPrompt.isPending ? (
            <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <SparklesIcon className="size-3.5" aria-hidden />
          )}
          Build Search
        </Button>
      </form>

      {bannerMsg ? (
        <p className="rounded-md bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {bannerMsg}
        </p>
      ) : null}
      {errorMsg ? (
        <p className="rounded-md bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          {errorMsg}
        </p>
      ) : null}

      {/* Live Search Progress Banner */}
      <SearchProgressBanner
        task={activeTaskQuery.data ?? null}
        liveProgress={liveProgress}
        cancelling={cancelSearch.isPending}
        retrying={retrySearch.isPending}
        onCancel={(id) => void cancelSearch.mutate(id)}
        onRetry={(id) => void retrySearch.mutate(id)}
      />

      {/* Sub-navigation Tabs */}
      <Tabs
        value={subTab}
        onValueChange={(v) => setSubTab(v as typeof subTab)}
        className="flex min-h-0 flex-1 flex-col gap-3"
      >
        <TabsList
          variant="underline"
          className="h-auto min-h-11 w-full justify-start gap-4 overflow-x-auto [&_[role=tab]]:min-h-11 [&_[role=tab]]:shrink-0"
        >
          <TabsTrigger value="discover" className="gap-1 px-0 text-xs">
            <CompassIcon className="size-3.5" aria-hidden />
            Jobs ({totalJobs})
          </TabsTrigger>
          <TabsTrigger value="profiles" className="gap-1 px-0 text-xs">
            <SlidersHorizontalIcon className="size-3.5" aria-hidden />
            Profiles & Keywords
          </TabsTrigger>
          <TabsTrigger value="sources" className="gap-1 px-0 text-xs">
            <Building2Icon className="size-3.5" aria-hidden />
            Companies & Sources
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1 px-0 text-xs">
            <HistoryIcon className="size-3.5" aria-hidden />
            History & Compare
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: DISCOVER & RESULTS */}
        <TabsContent value="discover" className="mt-0 space-y-3">
          {/* Quick Launch Bar */}
          <div className="space-y-2.5 rounded-lg border border-border/70 bg-card/40 p-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Search Profile</Label>
                <Select
                  value={activeProfile?.id ?? 'none'}
                  onValueChange={(val) => {
                    const found = profiles.find((p) => p.id === val)
                    if (found) loadProfileIntoEditor(found)
                  }}
                >
                  <SelectTrigger size="sm" className="h-8 w-full text-xs">
                    <SelectValue placeholder="Default criteria" />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.length === 0 ? (
                      <SelectItem value="none">Default (Resume + Keywords)</SelectItem>
                    ) : (
                      profiles.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Match Against Resume</Label>
                <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
                  <SelectTrigger size="sm" className="h-8 w-full text-xs">
                    <SelectValue placeholder="Active Default Resume" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">Active Default Resume</SelectItem>
                    {resumes.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.label}
                        {r.is_default ? ' (Default)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-end gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  className="h-8 flex-1 gap-1.5 text-xs"
                  disabled={startSearch.isPending}
                  onClick={() => void handleStartSearch()}
                >
                  {startSearch.isPending ? (
                    <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <PlayIcon className="size-3.5" aria-hidden />
                  )}
                  Start Search
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 px-2 text-xs"
                  disabled={syncApplications.isPending}
                  title="Re-check all discovered jobs against your live Application Tracker"
                  onClick={() =>
                    void syncApplications.mutateAsync().then((res) =>
                      notify(`Synced ${res.checked} jobs · ${res.updated} updated`),
                    )
                  }
                >
                  <RefreshCwIcon
                    className={`size-3.5 ${syncApplications.isPending ? 'animate-spin' : ''}`}
                    aria-hidden
                  />
                </Button>
              </div>
            </div>

            {/* Live Sources Toggle Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs font-medium text-muted-foreground">Live Sources:</span>
              {liveSearchableSources.map((src) => {
                const active = selectedSources.includes(src.source_id)
                return (
                  <button
                    key={src.source_id}
                    type="button"
                    title={src.notes}
                    onClick={() => toggleSource(src.source_id)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
                      active
                        ? 'border-primary bg-primary/15 font-medium text-foreground'
                        : 'border-border/60 bg-background text-muted-foreground hover:bg-muted/50'
                    }`}
                  >
                    <span>{src.display_name}</span>
                    {!src.configured ? (
                      <span className="text-xs opacity-70">(key needed)</span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Filter & Sort Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/20 p-2.5 text-xs">
            <div className="relative min-w-[160px] flex-1">
              <SearchIcon className="pointer-events-none absolute top-2 left-2 size-3.5 text-muted-foreground" />
              <Input
                className="h-8 pl-7 text-xs"
                placeholder="Filter title, company, skills…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger size="sm" className="h-8 w-[130px] text-xs">
                <FilterIcon className="mr-1 size-3" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Criteria</SelectItem>
                <SelectItem value="MEETS_CRITERIA">Meets Criteria</SelectItem>
                <SelectItem value="INSUFFICIENT_INFO">Insufficient Info</SelectItem>
                <SelectItem value="DOES_NOT_MEET">Does Not Meet</SelectItem>
              </SelectContent>
            </Select>

            <Select value={appStatusFilter} onValueChange={setAppStatusFilter}>
              <SelectTrigger size="sm" className="h-8 w-[135px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All App Status</SelectItem>
                <SelectItem value="NOT_APPLIED">Not Applied Yet</SelectItem>
                <SelectItem value="ALREADY_APPLIED">Already Applied</SelectItem>
                <SelectItem value="APPLICATION_IN_PROGRESS">In Progress</SelectItem>
                <SelectItem value="POSSIBLY_APPLIED">Possibly Applied</SelectItem>
                <SelectItem value="PREVIOUSLY_REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>

            <Select value={workModeFilter} onValueChange={setWorkModeFilter}>
              <SelectTrigger size="sm" className="h-8 w-[105px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any Mode</SelectItem>
                <SelectItem value="remote">Remote</SelectItem>
                <SelectItem value="hybrid">Hybrid</SelectItem>
                <SelectItem value="onsite">Onsite</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger size="sm" className="h-8 w-[115px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                {allSources.map((src) => (
                  <SelectItem key={`flt-${src.source_id}`} value={src.source_id}>
                    {src.display_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={minMatchScore} onValueChange={setMinMatchScore}>
              <SelectTrigger size="sm" className="h-8 w-[105px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Any Score</SelectItem>
                <SelectItem value="50">50%+ Match</SelectItem>
                <SelectItem value="70">70%+ Match</SelectItem>
                <SelectItem value="85">85%+ Match</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger size="sm" className="h-8 w-[125px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="match_score">Best Match</SelectItem>
                <SelectItem value="ats_score">Highest ATS</SelectItem>
                <SelectItem value="posted_at">Newest Posted</SelectItem>
                <SelectItem value="recent">Recently Found</SelectItem>
              </SelectContent>
            </Select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
              <Switch checked={savedOnly} onCheckedChange={setSavedOnly} />
              Saved
            </label>

            {filterSearchId ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-6 px-2 text-xs"
                onClick={() => setFilterSearchId(null)}
              >
                Viewing single run ×
              </Button>
            ) : null}
          </div>

          {/* Job Results List */}
          {jobsQuery.isLoading ? (
            <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
              <Loader2Icon className="mr-2 size-4 animate-spin" />
              Loading discovered jobs…
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/70 p-6 text-center">
              <CompassIcon className="mx-auto size-7 text-muted-foreground/60" aria-hidden />
              <p className="mt-2 text-sm font-medium">No matching jobs yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Use the AI Search Assistant above or click <strong>Start Search</strong> to discover
                jobs from live APIs, company ATS boards, or capture any job tab with{' '}
                <strong>Send to Discovery</strong>.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {jobs.map((item) => {
                const job = item.job
                const appMeta = applicationBadgeMeta(item.application_status)
                return (
                  <li
                    key={item.result_id}
                    className={`${JA_CARD_CLASSES} space-y-2 p-4 transition-colors hover:border-foreground/20`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="text-left text-sm font-semibold leading-snug hover:text-primary hover:underline"
                          >
                            {job.job_title}
                          </button>
                          <Badge variant="outline" className="h-4 px-1.5 text-xs">
                            {job.source}
                          </Badge>
                          {item.filter_status === 'INSUFFICIENT_INFO' ? (
                            <Badge
                              variant="outline"
                              title={item.filter_reasons.join('; ')}
                              className="h-4 border-amber-500/40 px-1.5 text-xs text-amber-700 dark:text-amber-300"
                            >
                              Info Missing
                            </Badge>
                          ) : null}
                          {appMeta ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (item.matched_application_id && onSelectApplication) {
                                  onSelectApplication(item.matched_application_id)
                                } else {
                                  setDetailItem(item)
                                }
                              }}
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${appMeta.className}`}
                            >
                              {appMeta.label}
                            </button>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground/90">
                            {job.company_name || 'Unknown Company'}
                          </span>
                          {job.location ? (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPinIcon className="size-3" aria-hidden />
                              {job.location}
                            </span>
                          ) : null}
                          {job.work_mode ? (
                            <span className="capitalize">· {job.work_mode}</span>
                          ) : null}
                          {job.salary_range ? <span>· {job.salary_range}</span> : null}
                          {job.posted_at ? (
                            <span>· {new Date(job.posted_at).toLocaleDateString()}</span>
                          ) : null}
                        </div>
                      </div>

                      {/* Separate Match Score & Est. ATS Score */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <div
                          className={`rounded-md px-2 py-1 text-center ${matchPillColor(item.job_match_score)}`}
                        >
                          <span className="block text-xs uppercase opacity-80">Match</span>
                          <span className="text-xs font-bold tabular-nums">
                            {typeof item.job_match_score === 'number'
                              ? `${Math.round(item.job_match_score)}%`
                              : '—'}
                          </span>
                        </div>
                        <div
                          className={`rounded-md px-2 py-1 text-center ${matchPillColor(item.ats_compatibility_score)}`}
                          title="Estimated ATS Compatibility (heuristic)"
                        >
                          <span className="block text-xs uppercase opacity-80">Est. ATS</span>
                          <span className="text-xs font-bold tabular-nums">
                            {typeof item.ats_compatibility_score === 'number'
                              ? `${Math.round(item.ats_compatibility_score)}%`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Matched & Missing Skills Preview */}
                    {(item.matching_skills.length > 0 || item.missing_skills.length > 0) ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {item.matching_skills.slice(0, 5).map((sk) => (
                          <Badge
                            key={`ok-${sk}`}
                            variant="secondary"
                            className="h-4 bg-emerald-500/10 px-1.5 text-xs font-normal text-emerald-700 dark:text-emerald-300"
                          >
                            ✓ {sk}
                          </Badge>
                        ))}
                        {item.missing_skills.slice(0, 4).map((sk) => (
                          <Badge
                            key={`no-${sk}`}
                            variant="secondary"
                            className="h-4 bg-rose-500/10 px-1.5 text-xs font-normal text-rose-700 dark:text-rose-300"
                          >
                            × {sk}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {/* Quick Card Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-xs"
                          onClick={() => setDetailItem(item)}
                        >
                          Compare & Details
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-6 gap-1 px-2 text-xs"
                          onClick={() => setTailorItem(item)}
                        >
                          <SparklesIcon className="size-3" aria-hidden />
                          Tailor Resume
                        </Button>
                        {item.application_status === 'NOT_APPLIED' ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 gap-1 px-2 text-xs"
                              onClick={() =>
                                void trackJob
                                  .mutateAsync(job.id)
                                  .then(() => notify(`Tracked "${job.job_title}"`))
                              }
                            >
                              <BriefcaseIcon className="size-3" aria-hidden />
                              Track
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 gap-1 px-2 text-xs"
                              onClick={() =>
                                void markApplied
                                  .mutateAsync(job.id)
                                  .then(() => notify(`Marked "${job.job_title}" as Applied`))
                              }
                            >
                              <CheckCircle2Icon className="size-3" aria-hidden />
                              Mark Applied
                            </Button>
                          </>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        {job.job_url ? (
                          <Button type="button" size="icon-sm" variant="ghost" asChild>
                            <a
                              href={job.job_url}
                              target="_blank"
                              rel="noreferrer"
                              aria-label="Open external job listing"
                            >
                              <ExternalLinkIcon className="size-3.5" />
                            </a>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="icon-sm"
                          variant={item.is_saved ? 'secondary' : 'ghost'}
                          aria-label={item.is_saved ? 'Unsave job' : 'Save job'}
                          onClick={() =>
                            void saveJob.mutate({ jobId: job.id, value: !item.is_saved })
                          }
                        >
                          {item.is_saved ? (
                            <BookmarkCheckIcon className="size-3.5 text-primary" />
                          ) : (
                            <BookmarkIcon className="size-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Dismiss job"
                          onClick={() =>
                            void dismissJob.mutate({ jobId: job.id, value: true })
                          }
                        >
                          <EyeOffIcon className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </TabsContent>

        {/* TAB 2: PROFILES & KEYWORD STRATEGY */}
        <TabsContent value="profiles" className="mt-0 space-y-4">
          {profiles.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${
                    activeProfile?.id === p.id
                      ? 'border-primary bg-primary/10 font-medium'
                      : 'border-border/60 bg-card/40'
                  }`}
                >
                  <button type="button" onClick={() => loadProfileIntoEditor(p)}>
                    {p.name}
                    {p.search_frequency !== 'manual' ? (
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({p.search_frequency})
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    onClick={() => void deleteProfile.mutate(p.id)}
                    className="ml-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2Icon className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className={`${JA_CARD_CLASSES} space-y-3 p-4 lg:col-span-7`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold">Search Profile & Recurring Schedule</h3>
              <Button
                type="submit"
                size="sm"
                className="h-8 gap-1 text-xs"
                disabled={createProfile.isPending || updateProfile.isPending}
              >
                <PlusIcon className="size-3" aria-hidden />
                Save Profile
              </Button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Profile Name</Label>
                <Input
                  className="h-8 text-xs"
                  value={profName}
                  onChange={(e) => setProfName(e.target.value)}
                  placeholder="Senior Backend Remote"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Target Roles (comma-separated)</Label>
                <Input
                  className="h-8 text-xs"
                  value={profRoles}
                  onChange={(e) => setProfRoles(e.target.value)}
                  placeholder="Senior Backend Engineer, Staff Python Engineer"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Core Skills</Label>
                <Input
                  className="h-8 text-xs"
                  value={profSkills}
                  onChange={(e) => setProfSkills(e.target.value)}
                  placeholder="Python, FastAPI, PostgreSQL, Docker"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Preferred Locations</Label>
                <Input
                  className="h-8 text-xs"
                  value={profLocations}
                  onChange={(e) => setProfLocations(e.target.value)}
                  placeholder="Remote, Bengaluru, San Francisco"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Work Modes</Label>
                <Input
                  className="h-8 text-xs"
                  value={profWorkModes}
                  onChange={(e) => setProfWorkModes(e.target.value)}
                  placeholder="remote, hybrid"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Excluded Keywords</Label>
                <Input
                  className="h-8 text-xs"
                  value={profExcluded}
                  onChange={(e) => setProfExcluded(e.target.value)}
                  placeholder="intern, unpaid, staffing agency"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div className="space-y-1">
                  <Label className="text-xs">Min Salary</Label>
                  <Input
                    className="h-8 text-xs"
                    type="number"
                    value={profMinSalary}
                    onChange={(e) => setProfMinSalary(e.target.value)}
                    placeholder="120000"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Posted Within (days)</Label>
                  <Input
                    className="h-8 text-xs"
                    type="number"
                    value={profPostedDays}
                    onChange={(e) => setProfPostedDays(e.target.value)}
                    placeholder="30"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Recurring Schedule</Label>
                  <Select value={profFrequency} onValueChange={setProfFrequency}>
                    <SelectTrigger size="sm" className="h-8 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">Manual Only</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Custom RSS Feed URLs (one per line)</Label>
                <Input
                  className="h-8 text-xs"
                  value={profFeedUrls}
                  onChange={(e) => setProfFeedUrls(e.target.value)}
                  placeholder="https://weworkremotely.com/remote-jobs.rss"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Custom Public Job URLs (one per line)</Label>
                <Input
                  className="h-8 text-xs"
                  value={profUserUrls}
                  onChange={(e) => setProfUserUrls(e.target.value)}
                  placeholder="https://company.com/careers/job-123"
                />
              </div>
            </div>
          </form>

          <div className="lg:col-span-5">
          <KeywordStrategyEditor
            strategy={effectiveStrategy}
            onChange={setDraftStrategy}
            generating={generateKeywords.isPending}
            saving={saveStrategy.isPending}
            canSave={Boolean(activeProfile?.id)}
            onGenerateAi={() => void handleGenerateKeywords()}
            onSave={() => {
              if (!activeProfile) return
              void saveStrategy
                .mutateAsync({ profileId: activeProfile.id, strategy: effectiveStrategy })
                .then((saved) => {
                  setDraftStrategy(saved)
                  notify('Keyword strategy saved & approved')
                })
            }}
          />
          </div>
          </div>
        </TabsContent>

        {/* TAB 3: COMPANIES & SOURCES CAPABILITY MATRIX */}
        <TabsContent value="sources" className="mt-0 space-y-5">
          <CompanyWatchlistPanel />

          <div className="space-y-2 border-t border-border/60 pt-4">
            <h3 className="text-xs font-semibold">Live API & Public Source Adapters</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {liveSearchableSources.map((src) => (
                <div
                  key={src.source_id}
                  className="space-y-1 rounded-md border border-border/60 bg-card/40 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{src.display_name}</span>
                    {capabilityBadge(src)}
                  </div>
                  <p className="text-xs text-muted-foreground">{src.notes}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-border/60 pt-4">
            <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-muted-foreground">
              <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Browser-Assisted Portals:</strong> Authenticated or bot-protected portals
                are never scraped illegally. Browse them normally and click{' '}
                <strong>Send to Discovery</strong> in the header bar above to score, match, and
                deduplicate any listing against your resume & application history.
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {browserAssistedSources.map((src) => (
                <Badge
                  key={src.source_id}
                  variant="outline"
                  title={src.notes}
                  className="gap-1 py-1 text-xs font-normal"
                >
                  <span>{src.display_name}</span>
                  <span className="text-xs text-amber-600 dark:text-amber-400">
                    Browser-Assisted
                  </span>
                </Badge>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: SEARCH HISTORY & COMPARE */}
        <TabsContent value="history" className="mt-0">
          <SearchHistoryPanel
            onSelectSearch={(id) => {
              setFilterSearchId(id)
              setActiveSearchId(id)
              setSubTab('discover')
            }}
            onRerunProfile={(task: SearchTask) => {
              void handleStartSearch(task.search_profile_id)
              setSubTab('discover')
            }}
          />
        </TabsContent>
      </Tabs>

      {/* Job Detail Drawer */}
      <DiscoveredJobDetailDrawer
        item={detailItem}
        open={detailItem !== null}
        onOpenChange={(open) => {
          if (!open) setDetailItem(null)
        }}
        onSelectApplication={onSelectApplication}
        onOpenTailor={(item) => setTailorItem(item)}
      />

      {/* Side-by-Side Grounded Resume Tailoring Dialog */}
      <ResumeImprovementDialog
        open={tailorItem !== null}
        onOpenChange={(open) => {
          if (!open) setTailorItem(null)
        }}
        job={tailorItem?.job ?? null}
        resumeId={selectedResumeId === 'default' ? null : selectedResumeId}
      />
    </div>
  )
}
