import type { ToolDefinition } from '@/core/registry'

export type CapabilityTag = 'page' | 'offline' | 'devtools' | 'popup' | 'panel' | 'capture'

/** Short surface label for catalog cards, derived from declared tool capabilities. */
export function capabilityTag(tool: ToolDefinition): CapabilityTag {
  const caps = new Set(tool.capabilities)
  if (caps.has('DEVTOOLS')) return 'devtools'
  if (caps.has('SCREEN_CAPTURE')) return 'capture'
  if (caps.has('PAGE_ACCESS') || caps.has('CONTENT_SCRIPT')) return 'page'
  if (caps.has('POPUP')) return 'popup'
  if (caps.has('SIDE_PANEL') && !caps.has('PAGE_ACCESS') && !caps.has('CONTENT_SCRIPT')) return 'offline'
  return 'panel'
}
