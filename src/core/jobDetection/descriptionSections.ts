/**
 * Structured job-description section detection. Headings such as
 * Responsibilities / Requirements are evidence; they are not invented.
 */
export type DescriptionSectionId =
  | 'overview'
  | 'responsibilities'
  | 'requirements'
  | 'qualifications'
  | 'benefits'
  | 'about_company'
  | 'how_to_apply'

export interface DescriptionSection {
  id: DescriptionSectionId
  heading: string
  present: boolean
}

const SECTION_ALIASES: Record<DescriptionSectionId, readonly string[]> = {
  overview: ['about the role', 'the role', 'overview', 'job summary', 'about this job', 'what you will do'],
  responsibilities: [
    'responsibilities',
    'key responsibilities',
    'duties',
    'what you will do',
    'day to day',
    'in this role',
  ],
  requirements: ['requirements', 'what we look for', 'must have', 'required skills', 'you will have'],
  qualifications: ['qualifications', 'minimum qualifications', 'preferred qualifications', 'education'],
  benefits: ['benefits', 'perks', 'what we offer', 'compensation and benefits'],
  about_company: ['about us', 'about the company', 'who we are', 'our mission'],
  how_to_apply: ['how to apply', 'application process', 'to apply'],
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function detectDescriptionSections(headings: readonly string[], bodyText: string): DescriptionSection[] {
  const haystack = `${headings.map(normalize).join('\n')}\n${normalize(bodyText)}`
  return (Object.keys(SECTION_ALIASES) as DescriptionSectionId[]).map((id) => {
    const aliases = SECTION_ALIASES[id]
    const heading = aliases.find((alias) => haystack.includes(alias)) ?? aliases[0]
    return { id, heading, present: aliases.some((alias) => haystack.includes(alias)) }
  })
}

export function hasResponsibilityOrRequirement(sections: readonly DescriptionSection[]): boolean {
  return sections.some((section) => (section.id === 'responsibilities' || section.id === 'requirements') && section.present)
}
