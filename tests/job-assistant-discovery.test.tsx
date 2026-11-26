// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { KeywordStrategyEditor } from '@/tools/career/job-assistant/discovery/KeywordStrategyEditor'
import { SearchProgressBanner } from '@/tools/career/job-assistant/discovery/SearchProgressBanner'
import { ResumeComparisonView } from '@/tools/career/job-assistant/resume/ResumeComparisonView'

afterEach(() => {
  cleanup()
})

describe('Job Discovery & Resume Intelligence UI components', () => {
  it('renders separate Match Score vs Estimated ATS Score, honest disclaimer, and two-column evidence table', () => {
    render(
      <ResumeComparisonView
        jobMatchScore={84}
        atsScore={76}
        matchSummary={{
          job_match_score: 84,
          match_band: 'Strong Match',
          dimension_scores: {
            required_skills: 85,
            experience: 100,
            education: null,
          },
          matching_skills: ['Python', 'FastAPI'],
          missing_skills: ['Kubernetes'],
          evidence_map: [
            {
              category: 'Required Skill',
              requirement: 'Python',
              status: 'matched',
              evidence: 'Built FastAPI services with Python',
            },
            {
              category: 'Required Skill',
              requirement: 'Kubernetes',
              status: 'missing',
              evidence: null,
            },
          ],
          strengths: ['Strong backend Python ownership'],
          weaknesses: ['Missing Kubernetes production evidence'],
        }}
        atsSummary={{
          estimated_ats_compatibility: 76,
          required_keyword_coverage: 80,
          preferred_keyword_coverage: 60,
          resume_readability: 92,
          formatting_risks: [
            {
              code: 'multi_column',
              severity: 'medium',
              message: 'Single-column layouts parse more reliably in legacy ATS systems.',
            },
          ],
          disclaimer:
            'Estimated ATS compatibility score; not an official score from any third-party portal.',
        }}
      />,
    )

    expect(screen.getByText('Job Match Score')).toBeInTheDocument()
    expect(screen.getByText('84%')).toBeInTheDocument()
    expect(screen.getByText('Estimated ATS Compatibility')).toBeInTheDocument()
    expect(screen.getByText('76%')).toBeInTheDocument()
    expect(screen.getByText(/not an official score/i)).toBeInTheDocument()
    expect(screen.getByText('Unknown (re-weighted)')).toBeInTheDocument()
    expect(screen.getByText('Matched')).toBeInTheDocument()
    expect(screen.getByText('Missing')).toBeInTheDocument()
    expect(screen.getByText('Built FastAPI services with Python')).toBeInTheDocument()
    expect(screen.getByText(/Single-column layouts parse/i)).toBeInTheDocument()
  })

  it('renders live SSE progress with cancel button while active and retry button on partial failure', () => {
    const onCancel = vi.fn()
    const onRetry = vi.fn()

    const { rerender } = render(
      <SearchProgressBanner
        task={null}
        liveProgress={{
          searchId: 'search-1',
          status: 'DISCOVERING',
          stage: 'DISCOVERING',
          progressPercentage: 45,
          totalSources: 4,
          completedSources: 2,
          failedSources: 0,
          totalJobsDiscovered: 18,
          jobsDeduplicated: 3,
          jobsProcessed: 15,
          jobsFailed: 0,
          jobsMatched: 10,
          jobsAlreadyApplied: 2,
          message: 'Searching Greenhouse & Remotive…',
        }}
        onCancel={onCancel}
        onRetry={onRetry}
      />,
    )

    expect(screen.getByText('Searching Greenhouse & Remotive…')).toBeInTheDocument()
    expect(screen.getByText('45%')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onCancel).toHaveBeenCalledWith('search-1')

    rerender(
      <SearchProgressBanner
        task={{
          id: 'search-1',
          search_profile_id: null,
          resume_id: null,
          resume_version_id: null,
          trigger_kind: 'manual',
          priority: 'normal',
          search_status: 'PARTIALLY_COMPLETED',
          current_stage: 'COMPLETED',
          progress_percentage: 100,
          total_sources: 2,
          completed_sources: 1,
          failed_sources: 1,
          total_jobs_discovered: 12,
          jobs_deduplicated: 2,
          jobs_processed: 10,
          jobs_failed: 0,
          jobs_filtered: 10,
          jobs_matched: 8,
          jobs_already_applied: 1,
          cancel_requested: false,
          started_at: null,
          completed_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          keywords_snapshot: {},
          sources_snapshot: ['remotive', 'arbeitnow'],
          profile_snapshot: {},
          error_summary: 'arbeitnow: HTTP 503',
          source_runs: [
            {
              id: 'r1',
              search_id: 'search-1',
              source_id: 'remotive',
              capability: 'official_api',
              status: 'completed',
              attempts: 1,
              jobs_found: 12,
              from_cache: false,
              duration_ms: 210,
              error_message: null,
              started_at: null,
              completed_at: null,
            },
            {
              id: 'r2',
              search_id: 'search-1',
              source_id: 'arbeitnow',
              capability: 'official_api',
              status: 'failed',
              attempts: 1,
              jobs_found: 0,
              from_cache: false,
              duration_ms: 450,
              error_message: 'HTTP 503',
              started_at: null,
              completed_at: null,
            },
          ],
        }}
        liveProgress={null}
        onCancel={onCancel}
        onRetry={onRetry}
      />,
    )

    expect(screen.getByText('remotive')).toBeInTheDocument()
    expect(screen.getByText('arbeitnow')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /retry failed/i }))
    expect(onRetry).toHaveBeenCalledWith('search-1')
  })

  it('allows adding/removing keyword chips and triggering AI expansion & save', () => {
    const onChange = vi.fn()
    const onGenerateAi = vi.fn()
    const onSave = vi.fn()

    render(
      <KeywordStrategyEditor
        strategy={{
          primary_titles: ['Backend Engineer'],
          alternative_titles: [],
          required_skills: ['Python'],
          preferred_skills: [],
          keyword_combinations: [],
          boolean_queries: ['("Backend Engineer") AND ("Python")'],
          excluded_keywords: ['Intern'],
          location_queries: ['Remote'],
          reasoning: 'Expanded from Backend Engineer profile.',
          source_mode: 'deterministic',
          approved: false,
        }}
        onChange={onChange}
        onGenerateAi={onGenerateAi}
        onSave={onSave}
        canSave
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /ai expand keywords/i }))
    expect(onGenerateAi).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /save strategy/i }))
    expect(onSave).toHaveBeenCalledTimes(1)

    const skillInput = screen.getByPlaceholderText(/add skill/i)
    fireEvent.change(skillInput, { target: { value: 'FastAPI' } })
    fireEvent.keyDown(skillInput, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        required_skills: ['Python', 'FastAPI'],
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: /remove intern/i }))
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        excluded_keywords: [],
      }),
    )
  })
})
