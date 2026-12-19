export { captureSelectorSnapshot } from './capture'
export {
  captureElementInspect,
  captureInspectByIdentity,
  type BoxEdges,
  type ElementInspect,
  type InspectListener,
  type MatchedStyleRule,
} from './inspect'
export { snapshotFromCaptured } from './fromCaptured'
export { generateCssCandidates } from './css'
export {
  cssAttrEquals,
  cssClassTokens,
  cssIdSelector,
  escapeCssAttr,
  escapeCssIdent,
  xpathLiteral,
} from './escape'
export { FRAMEWORK_LABELS, frameworkSnippets, type FrameworkOptions } from './frameworks'
export { bestCandidate, candidatesByKind, generateCandidates, type GenerateOptions } from './generate'
export {
  isLetXPathPriorityPick,
  letxpathMerge,
  pinLetXPathDefault,
  rankWithLetXPathDefault,
  type LetXPathMergeOptions,
} from './letxpathMerge'
export { letxpathSnippets, type SnippetOptions } from './letxpathSnippets'
export {
  DEFAULT_ATTRIBUTE_PRIORITY,
  type LetXPathBundle,
  type LetXPathCandidateMeta,
  type LetXPathCypressRow,
  type LetXPathFamily,
  type LetXPathLocator,
  type LetXPathPlaywrightRow,
  type PomAction,
  type PomLanguage,
  type PomNames,
  type PomTemplates,
} from './letxpathTypes'
export { DEFAULT_POM_TEMPLATES, seleniumJavaLocator } from './snippetBuilders'
export {
  isValidAttributeName,
  normalizeAttributeName,
  sanitizeAttributePriority,
} from './attributePriority'
export { applyScores, compareCandidates, rankCandidates, scoreCandidate, uniquenessOf } from './score'
export { generatedClassesOf, isGeneratedClass, looksStableId } from './stability'
export type {
  CandidateContext,
  EvaluationResult,
  FrameworkId,
  FrameworkSnippet,
  RankMode,
  SelectorCandidate,
  SelectorKind,
  SelectorSnapshot,
  SelectorStrategy,
  Uniqueness,
} from './types'
export { RANK_MODES, STABLE_ATTRIBUTES, STRATEGY_PRIORITY, TEST_ATTRIBUTES } from './types'
export { applyEvaluation, interpretQuery, statusLabel } from './validate'
export { filterLocatorGroup, type LocatorGroup } from './locatorGroups'
export { resolveLocatorQuery, utilityCandidatesFrom } from './utility'
export { matchBadgeState, type MatchBadgeState, type MatchBadgeTone } from './matchStatus'
export { generateXPathCandidates, xpathStructural } from './xpath'
