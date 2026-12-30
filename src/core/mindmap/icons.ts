/**
 * Curated topic icons. Documents store the id; the emoji is only a render-time mapping,
 * so raw emoji text never goes into the model.
 */
export const ICONS: Readonly<Record<string, string>> = {
  rocket: '\u{1F680}',
  star: '\u{2B50}',
  check: '\u{2705}',
  warning: '\u{26A0}\u{FE0F}',
  idea: '\u{1F4A1}',
  pin: '\u{1F4CC}',
  flag: '\u{1F6A9}',
  calendar: '\u{1F4C5}',
  clock: '\u{23F0}',
  bug: '\u{1F41B}',
  lock: '\u{1F512}',
  link: '\u{1F517}',
  book: '\u{1F4D6}',
  target: '\u{1F3AF}',
  fire: '\u{1F525}',
  heart: '\u{2764}\u{FE0F}',
  question: '\u{2753}',
  people: '\u{1F465}',
  money: '\u{1F4B0}',
  chart: '\u{1F4C8}',
  gear: '\u{2699}\u{FE0F}',
  trophy: '\u{1F3C6}',
  wrench: '\u{1F527}',
}

export const ICON_IDS = Object.keys(ICONS)

export function iconEmoji(id: string): string | undefined {
  return ICONS[id]
}
