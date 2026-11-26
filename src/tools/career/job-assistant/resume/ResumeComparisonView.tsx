import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  HelpCircleIcon,
  InfoIcon,
  MinusCircleIcon,
  SparklesIcon,
  XCircleIcon,
} from 'lucide-react'

import { Badge } from '@/shared/components/ui/badge'

import type { AtsSummaryPayload, MatchSummaryPayload } from '../discovery/api'

const DIMENSION_LABELS: Record<string, string> = {
  required_skills: 'Required Skills',
  preferred_skills: 'Preferred Skills',
  role_title: 'Role & Title Alignment',
  experience: 'Experience Level',
  education: 'Education',
  location_work_mode: 'Location & Work Mode',
  semantic_similarity: 'Semantic & Domain Fit',
}

function scoreColorClass(score: number | null | undefined): string {
  if (typeof score !== 'number') return 'text-muted-foreground'
  if (score >= 78) return 'text-emerald-600 dark:text-emerald-400'
  if (score >= 58) return 'text-amber-600 dark:text-amber-400'
  return 'text-rose-600 dark:text-rose-400'
}

function statusPill(status: string) {
  switch (status) {
    case 'matched':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2Icon className="size-3" aria-hidden />
          Matched
        </span>
      )
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
          <MinusCircleIcon className="size-3" aria-hidden />
          Partial
        </span>
      )
    case 'missing':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          <XCircleIcon className="size-3" aria-hidden />
          Missing
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          <HelpCircleIcon className="size-3" aria-hidden />
          Unknown
        </span>
      )
  }
}

export function ResumeComparisonView({
  matchSummary,
  atsSummary,
  jobMatchScore,
  atsScore,
}: {
  matchSummary?: MatchSummaryPayload | null
  atsSummary?: AtsSummaryPayload | null
  jobMatchScore?: number | null
  atsScore?: number | null
}) {
  const effectiveMatchScore = jobMatchScore ?? matchSummary?.job_match_score ?? null
  const effectiveAtsScore = atsScore ?? atsSummary?.estimated_ats_compatibility ?? null
  const dimensions = matchSummary?.dimension_scores ?? {}
  const evidenceMap = matchSummary?.evidence_map ?? []
  const matchingSkills = matchSummary?.matching_skills ?? []
  const partialSkills = matchSummary?.partial_skills ?? []
  const missingSkills = matchSummary?.missing_skills ?? []
  const risks = atsSummary?.formatting_risks ?? []
  const strengths = matchSummary?.strengths ?? atsSummary?.strengths ?? []
  const weaknesses = matchSummary?.weaknesses ?? atsSummary?.weaknesses ?? []
  const recommendations = matchSummary?.recommendations ?? atsSummary?.recommendations ?? []

  if (effectiveMatchScore === null && effectiveAtsScore === null && evidenceMap.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground">
        Upload or select a resume to view explainable Job Match and Estimated ATS Compatibility scores.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border/70 bg-card/50 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Job Match Score
            </span>
            {matchSummary?.match_band ? (
              <Badge variant="secondary" className="text-xs">
                {matchSummary.match_band}
              </Badge>
            ) : null}
          </div>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${scoreColorClass(effectiveMatchScore)}`}>
            {typeof effectiveMatchScore === 'number' ? `${Math.round(effectiveMatchScore)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Weighted hybrid score across skills, role, experience, education, location & semantic fit.
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-card/50 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Estimated ATS Compatibility
            </span>
            <Badge variant="outline" className="text-xs">
              Heuristic
            </Badge>
          </div>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${scoreColorClass(effectiveAtsScore)}`}>
            {typeof effectiveAtsScore === 'number' ? `${Math.round(effectiveAtsScore)}%` : '—'}
          </p>
          <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
            {typeof atsSummary?.required_keyword_coverage === 'number' ? (
              <span>Req KW: {Math.round(atsSummary.required_keyword_coverage)}%</span>
            ) : null}
            {typeof atsSummary?.preferred_keyword_coverage === 'number' ? (
              <span>Pref KW: {Math.round(atsSummary.preferred_keyword_coverage)}%</span>
            ) : null}
            {typeof atsSummary?.resume_readability === 'number' ? (
              <span>Readability: {Math.round(atsSummary.resume_readability)}%</span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-md border border-blue-500/25 bg-blue-500/5 px-3 py-2 text-xs text-muted-foreground">
        <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-blue-500" aria-hidden />
        <span>
          {atsSummary?.disclaimer ||
            'Estimated ATS compatibility score based on keyword coverage, experience/education alignment, and document readability. Actual employer ATS rules vary by company.'}
        </span>
      </div>

      {Object.keys(dimensions).length > 0 ? (
        <div className="space-y-2 rounded-lg border border-border/60 p-3">
          <h4 className="text-xs font-semibold">Match Dimension Breakdown</h4>
          <div className="space-y-1.5">
            {Object.entries(dimensions).map(([dim, val]) => {
              const pct = typeof val === 'number' ? Math.max(0, Math.min(100, Math.round(val))) : null
              return (
                <div key={dim} className="space-y-0.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{DIMENSION_LABELS[dim] ?? dim}</span>
                    <span className="font-medium tabular-nums">
                      {pct !== null ? `${pct}%` : 'Unknown (re-weighted)'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct === null
                          ? 'w-0'
                          : pct >= 75
                            ? 'bg-emerald-500'
                            : pct >= 50
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct ?? 0}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border/60 p-3">
          <h4 className="mb-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Matched & Partial Skills ({matchingSkills.length + partialSkills.length})
          </h4>
          <div className="flex flex-wrap gap-1">
            {matchingSkills.map((skill) => (
              <Badge
                key={`m-${skill}`}
                variant="secondary"
                className="bg-emerald-500/15 text-xs text-emerald-700 dark:text-emerald-300"
              >
                {skill}
              </Badge>
            ))}
            {partialSkills.map((skill) => (
              <Badge
                key={`p-${skill}`}
                variant="secondary"
                className="bg-amber-500/15 text-xs text-amber-700 dark:text-amber-300"
              >
                ~ {skill}
              </Badge>
            ))}
            {matchingSkills.length === 0 && partialSkills.length === 0 ? (
              <span className="text-xs text-muted-foreground">No matched skills detected.</span>
            ) : null}
          </div>
        </div>

        <div className="rounded-lg border border-border/60 p-3">
          <h4 className="mb-2 text-xs font-semibold text-rose-700 dark:text-rose-400">
            Missing Skills ({missingSkills.length})
          </h4>
          <div className="flex flex-wrap gap-1">
            {missingSkills.map((skill) => (
              <Badge
                key={`miss-${skill}`}
                variant="secondary"
                className="bg-rose-500/15 text-xs text-rose-700 dark:text-rose-300"
              >
                {skill}
              </Badge>
            ))}
            {missingSkills.length === 0 ? (
              <span className="text-xs text-muted-foreground">No major skill gaps detected.</span>
            ) : null}
          </div>
        </div>
      </div>

      {evidenceMap.length > 0 ? (
        <div className="rounded-lg border border-border/60">
          <div className="grid grid-cols-12 border-b border-border/60 bg-muted/40 px-3 py-1.5 text-xs font-semibold">
            <span className="col-span-5">Job Requirement</span>
            <span className="col-span-2 text-center">Status</span>
            <span className="col-span-5">Resume Evidence</span>
          </div>
          <div className="divide-y divide-border/50">
            {evidenceMap.map((row, idx) => (
              <div
                key={`${row.requirement}-${idx}`}
                className="grid grid-cols-12 items-start gap-2 px-3 py-2 text-xs"
              >
                <div className="col-span-5">
                  <span className="font-medium">{row.requirement}</span>
                  <span className="ml-1.5 text-xs text-muted-foreground">({row.category})</span>
                </div>
                <div className="col-span-2 flex justify-center">{statusPill(row.status)}</div>
                <div className="col-span-5 text-muted-foreground">
                  {row.evidence ||
                    (row.status === 'missing' ? 'Not evidenced in current resume' : '—')}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {risks.length > 0 ? (
        <div className="space-y-1.5 rounded-lg border border-amber-500/35 bg-amber-500/5 p-3">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangleIcon className="size-3.5" aria-hidden />
            ATS Formatting & Parseability Risks
          </h4>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {risks.map((risk, idx) => (
              <li key={`${risk.code}-${idx}`}>
                <span className="font-medium uppercase text-foreground">[{risk.severity}]</span>{' '}
                {risk.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {strengths.length > 0 || weaknesses.length > 0 || recommendations.length > 0 ? (
        <div className="space-y-2 rounded-lg border border-border/60 p-3 text-xs">
          {strengths.length > 0 ? (
            <div>
              <p className="font-semibold text-emerald-700 dark:text-emerald-400">Strengths</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                {strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {weaknesses.length > 0 ? (
            <div>
              <p className="font-semibold text-rose-700 dark:text-rose-400">Gaps & Weaknesses</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                {weaknesses.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {recommendations.length > 0 ? (
            <div>
              <p className="flex items-center gap-1 font-semibold text-primary">
                <SparklesIcon className="size-3" aria-hidden />
                Recommendations
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                {recommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
