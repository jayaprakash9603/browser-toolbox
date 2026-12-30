import { parseRoadmapText } from './parse'
import type { RoadmapDocument, RoadmapView } from './types'

/**
 * Bundled sample roadmaps, one per view, read from `docs/roadmap/samples`. Each file goes through
 * the same parser as user files, so a broken sample is dropped rather than shown.
 */
const RAW_SAMPLES = import.meta.glob<string>('../../../docs/roadmap/samples/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export const ROADMAP_SAMPLES: readonly RoadmapDocument[] = Object.values(RAW_SAMPLES).flatMap(
  (text) => {
    const result = parseRoadmapText(text)
    return result.ok ? [result.document] : []
  },
)

/** The sample for a view, or undefined if none is bundled. */
export function sampleForView(view: RoadmapView): RoadmapDocument | undefined {
  return ROADMAP_SAMPLES.find((doc) => doc.view === view)
}
