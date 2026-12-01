import { describe, expect, it } from 'vitest'

import { capabilityTag } from '@/app/pages/all-tools/capabilityTag'
import { catalogLetters, groupCatalog, letterOf, sortCatalogRows } from '@/app/pages/all-tools/groupCatalog'
import type { Row } from '@/app/pages/all-tools/ToolRow'
import type { ToolDefinition } from '@/core/registry'

function row(name: string, categoryId: string, capabilities: ToolDefinition['capabilities'] = ['SIDE_PANEL']): Row {
  return {
    tool: {
      id: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      capabilities,
    } as ToolDefinition,
    name,
    description: `${name} description`,
    categoryName: categoryId,
    categoryId,
    haystack: name.toLowerCase(),
  }
}

describe('all tools catalog', () => {
  it('groups A–Z by first letter and categories in section order', () => {
    const rows = [
      row('Color Picker', 'design-accessibility'),
      row('Ad Blocker', 'web-security'),
      row('API Request Builder', 'develop-qa'),
      row('PDF Toolkit', 'files-media'),
    ]
    const az = groupCatalog(rows, 'az', 'az', [], ['develop-qa', 'design-accessibility', 'web-security', 'files-media'])
    expect(az.map((group) => group.id)).toEqual(['A', 'C', 'P'])
    expect(az[0].rows.map((item) => item.name)).toEqual(['Ad Blocker', 'API Request Builder'])

    const categories = groupCatalog(rows, 'categories', 'az', [], [
      'develop-qa',
      'design-accessibility',
      'web-security',
      'files-media',
    ])
    expect(categories.map((group) => group.id)).toEqual([
      'develop-qa',
      'design-accessibility',
      'web-security',
      'files-media',
    ])
  })

  it('sorts most used by recent order before name', () => {
    const rows = [row('Color Picker', 'design'), row('Ad Blocker', 'web'), row('API Request Builder', 'develop')]
    const sorted = sortCatalogRows(rows, 'used', ['api-request-builder', 'ad-blocker'])
    expect(sorted.map((item) => item.name)).toEqual(['API Request Builder', 'Ad Blocker', 'Color Picker'])
  })

  it('lists letters present in the catalog', () => {
    expect(catalogLetters([row('Zoom', 'x'), row('Ad Blocker', 'y')])).toEqual(['A', 'Z'])
    expect(letterOf('PDF Toolkit')).toBe('P')
  })

  it('maps capabilities to catalog surface tags', () => {
    expect(capabilityTag({ capabilities: ['SIDE_PANEL'] } as ToolDefinition)).toBe('offline')
    expect(capabilityTag({ capabilities: ['SIDE_PANEL', 'PAGE_ACCESS'] } as ToolDefinition)).toBe('page')
    expect(capabilityTag({ capabilities: ['DEVTOOLS'] } as ToolDefinition)).toBe('devtools')
    expect(capabilityTag({ capabilities: ['SCREEN_CAPTURE'] } as ToolDefinition)).toBe('capture')
    expect(capabilityTag({ capabilities: ['POPUP'] } as ToolDefinition)).toBe('popup')
  })
})
