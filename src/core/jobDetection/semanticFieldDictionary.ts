/**
 * Order-independent semantic field groups. Matching is by meaning, not
 * document order. Sensitive identifiers are never stored as values.
 */
export type SemanticFieldGroup =
  | 'identity'
  | 'contact'
  | 'location'
  | 'work_authorization'
  | 'experience'
  | 'education'
  | 'skills'
  | 'resume'
  | 'cover_letter'
  | 'compensation'
  | 'availability'
  | 'application_question'

export const SEMANTIC_FIELD_GROUPS: readonly SemanticFieldGroup[] = [
  'identity',
  'contact',
  'location',
  'work_authorization',
  'experience',
  'education',
  'skills',
  'resume',
  'cover_letter',
  'compensation',
  'availability',
  'application_question',
]

const GROUP_PATTERNS: Record<SemanticFieldGroup, RegExp> = {
  identity: /\b(first[- ]?name|last[- ]?name|full[- ]?name|given[- ]?name|family[- ]?name|legal[- ]?name|preferred[- ]?name)\b/i,
  contact: /\b(e-?mail|phone|mobile|telephone|contact[- ]?number|(linkedin|github|portfolio)(\s*(url|profile|username|handle|link))?|personal[- ]?website)\b/i,
  location: /\b(city|state|province|postal|zip[- ]?code|country|current[- ]?location|address|street)\b/i,
  work_authorization:
    /\b(work[- ]?authori[sz]ation|visa|sponsorship|legally[- ]?authorized|eligible[- ]?to[- ]?work|citizen|right[- ]?to[- ]?work)\b/i,
  experience:
    /\b(current[- ]?company|employer|current[- ]?title|job[- ]?title|total[- ]?experience|years?[- ]?of[- ]?experience|work[- ]?history)\b/i,
  education: /\b(college|university|school|degree|qualification|major|gpa|graduation|education)\b/i,
  skills: /\b(skills?|tech[- ]?stack|languages?|proficiency|competenc)\b/i,
  resume: /\b(resume|curriculum[- ]?vitae|\bcv\b|upload[- ]?resume|attach[- ]?resume)\b/i,
  cover_letter: /\b(cover[- ]?letter|motivation[- ]?letter|supporting[- ]?statement)\b/i,
  compensation: /\b(current[- ]?(?:ctc|salary)|expected[- ]?(?:ctc|salary)|desired[- ]?salary|compensation)\b/i,
  availability: /\b(notice[- ]?period|start[- ]?date|availability|when[- ]?can[- ]?you[- ]?start|relocat)\b/i,
  application_question:
    /\b(why[- ]?do[- ]?you|why[- ]?are[- ]?you|how[- ]?did[- ]?you[- ]?hear|referred[- ]?by|tell[- ]?us|describe|additional[- ]?information)\b/i,
}

export function classifySemanticGroup(label: string): SemanticFieldGroup | null {
  const text = label.replace(/\s+/g, ' ').trim()
  if (!text) return null
  if (/\b(search|filter|jump\s+to)\b/i.test(text)) return null
  for (const group of SEMANTIC_FIELD_GROUPS) {
    if (GROUP_PATTERNS[group].test(text)) return group
  }
  return null
}

export function normalizeFieldKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80)
}

export function groupCoverage(
  labels: readonly string[],
): Record<SemanticFieldGroup, { present: boolean; labels: string[] }> {
  const result = Object.fromEntries(
    SEMANTIC_FIELD_GROUPS.map((group) => [group, { present: false, labels: [] as string[] }]),
  ) as Record<SemanticFieldGroup, { present: boolean; labels: string[] }>
  for (const label of labels) {
    const group = classifySemanticGroup(label)
    if (!group) continue
    result[group].present = true
    result[group].labels.push(label)
  }
  return result
}
