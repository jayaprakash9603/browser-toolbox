export interface MultiStepProgress {
  currentStep: number | null
  totalSteps: number | null
  visitedSteps: number[]
  isReviewStep: boolean
  isFinalStep: boolean
  heading: string | null
}

const STEP_RE = /\b(?:step|page|stage)\s+(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b/i
const REVIEW_RE = /\b(review|preview|summary|confirm(?:ation)?)\b/i

export function parseStepProgress(text: string, previous?: MultiStepProgress): MultiStepProgress {
  const match = STEP_RE.exec(text)
  const current = match ? Number(match[1]) : previous?.currentStep ?? null
  const total = match ? Number(match[2]) : previous?.totalSteps ?? null
  const visited = new Set(previous?.visitedSteps ?? [])
  if (typeof current === 'number' && Number.isFinite(current)) visited.add(current)
  const headingMatch = text.match(/\b(review your application|application summary|preview application)\b/i)
  const isReview = Boolean(headingMatch) || (Boolean(current && total) && current === total && REVIEW_RE.test(text))
  return {
    currentStep: current,
    totalSteps: total,
    visitedSteps: [...visited].sort((a, b) => a - b),
    isReviewStep: isReview,
    isFinalStep: Boolean(current && total && current >= total) || isReview,
    heading: headingMatch?.[0] ?? previous?.heading ?? null,
  }
}

export function mergeStepProgress(previous: MultiStepProgress, incoming: MultiStepProgress): MultiStepProgress {
  const visited = [...new Set([...previous.visitedSteps, ...incoming.visitedSteps])].sort((a, b) => a - b)
  return {
    currentStep: incoming.currentStep ?? previous.currentStep,
    totalSteps: incoming.totalSteps ?? previous.totalSteps,
    visitedSteps: visited,
    isReviewStep: incoming.isReviewStep || previous.isReviewStep,
    isFinalStep: incoming.isFinalStep || previous.isFinalStep,
    heading: incoming.heading || previous.heading,
  }
}
