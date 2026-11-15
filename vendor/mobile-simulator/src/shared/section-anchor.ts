// Imported by the device-frame script and the tab's scroll script too, so this file imports
// nothing.

/** What names a section across devices: its id, or else its tag, text and place among its kind. */
export type SectionKey = { id: string; tag: string; text: string; index: number };

/** A section where it is on screen: its top relative to the top of the viewport, in pixels. */
export type PlacedSection = { key: SectionKey; top: number };

/** The section at the top of the viewport and how far through it the viewport is, 0 to 1. */
export type SectionAnchor = { key: SectionKey; progress: number };

/** Elements that start a section: anything with an id, headings, and sections. */
export const SECTION_SELECTOR = "[id], h1, h2, h3, h4, h5, h6, section, [data-section]";

/**
 * The section the top of the viewport is in: the one that starts nearest above it. Progress is
 * how far the viewport's top has come from that section's start towards the next section's,
 * or towards the end of the page for the last one.
 */
export function pickAnchor(
  sections: readonly PlacedSection[],
  pageBottom: number,
): SectionAnchor | null {
  const sorted = [...sections].sort((a, b) => a.top - b.top);
  let at = -1;
  for (let i = 0; i < sorted.length; i++) if (sorted[i]!.top <= 1) at = i;
  if (at === -1) return null;
  const start = sorted[at]!.top;
  const next = sorted.slice(at + 1).find((s) => s.top > start + 1)?.top ?? pageBottom;
  const span = next - start;
  return { key: sorted[at]!.key, progress: span > 0 ? Math.min(1, Math.max(0, -start / span)) : 0 };
}

export function sameSection(a: SectionKey, b: SectionKey): boolean {
  if (a.id || b.id) return a.id === b.id;
  return a.tag === b.tag && a.text === b.text;
}

/** The section that matches `key`: by id, by tag and text, or by tag and place, in that order. */
export function findSection(
  sections: readonly PlacedSection[],
  key: SectionKey,
): PlacedSection | null {
  if (key.id) return sections.find((s) => s.key.id === key.id) ?? null;
  return (
    sections.find(
      (s) => !s.key.id && s.key.tag === key.tag && key.text && s.key.text === key.text,
    ) ??
    sections.find((s) => !s.key.id && s.key.tag === key.tag && s.key.index === key.index) ??
    null
  );
}

/**
 * How far to scroll by, from where the page is now, to bring the anchor's section to the top
 * at the same progress through it; null when this page has no such section.
 */
export function scrollForAnchor(
  sections: readonly PlacedSection[],
  anchor: SectionAnchor,
  pageBottom: number,
): number | null {
  const match = findSection(sections, anchor.key);
  if (!match) return null;
  const next =
    [...sections].filter((s) => s.top > match.top + 1).sort((a, b) => a.top - b.top)[0]?.top ??
    pageBottom;
  return match.top + anchor.progress * (next - match.top);
}

/** Most section starts looked at on each scroll, so a huge page stays smooth. */
const MAX_SECTIONS = 2000;

/** Where each section start in this document is, relative to the top of the viewport. */
export function placedSections(): PlacedSection[] {
  const counts = new Map<string, number>();
  const placed: PlacedSection[] = [];
  const found = document.querySelectorAll(SECTION_SELECTOR);
  for (let i = 0; i < found.length && i < MAX_SECTIONS; i++) {
    const el = found[i]!;
    const rect = el.getBoundingClientRect();
    // Hidden on this screen, as menus often are on one size and not another.
    if (rect.width === 0 && rect.height === 0) continue;
    const tag = el.tagName.toLowerCase();
    const index = counts.get(tag) ?? 0;
    counts.set(tag, index + 1);
    const heading = /^h[1-6]$/.test(tag);
    placed.push({
      key: {
        // Ids a framework makes up differ from one copy of the page to the next.
        id: el.id && !/\d{4,}|:r/.test(el.id) ? el.id : "",
        tag,
        text: heading ? (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80) : "",
        index,
      },
      top: rect.top,
    });
  }
  return placed;
}

export function isAnchor(value: unknown): value is SectionAnchor {
  const a = value as SectionAnchor | null;
  return (
    typeof a === "object" &&
    a !== null &&
    typeof a.progress === "number" &&
    typeof a.key?.id === "string" &&
    typeof a.key.tag === "string" &&
    typeof a.key.text === "string" &&
    typeof a.key.index === "number"
  );
}

const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
const pageBottom = () => document.documentElement.scrollHeight - window.scrollY;

/** Where this document is scrolled to, as a share of the way down and as a section. */
export function scrollReport(): { ratio: number; section: SectionAnchor | null } {
  const max = maxScroll();
  return {
    ratio: max > 0 ? window.scrollY / max : 0,
    section: pickAnchor(placedSections(), pageBottom()),
  };
}

/**
 * The scroll position that puts the same section at the top when this document has it, or
 * else the same share of the way down.
 */
export function scrollTopFor(ratio: number, section: unknown): number {
  const by = isAnchor(section) ? scrollForAnchor(placedSections(), section, pageBottom()) : null;
  return Math.max(0, by === null ? ratio * maxScroll() : window.scrollY + by);
}
