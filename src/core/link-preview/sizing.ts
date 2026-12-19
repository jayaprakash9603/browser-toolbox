import { LINK_PREVIEW_SIZE_PRESETS } from './constants'
import type { LinkPreviewSettings } from './types'

export function compactSizeFor(
  settings: Pick<LinkPreviewSettings, 'sizePreset' | 'width' | 'height'>,
): { width: number; height: number } {
  if (settings.sizePreset === 'custom') return { width: settings.width, height: settings.height }
  return LINK_PREVIEW_SIZE_PRESETS[settings.sizePreset]
}
