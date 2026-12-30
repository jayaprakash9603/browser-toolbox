import { describe, expect, it } from 'vitest'

import { createEmptyDocument, parseMindMapText } from '@/core/mindmap'
import { documentToEngineData, engineDataToDocument } from '@/mindmap-host/adapter'

describe('theme', () => {
  it('accepts light and dark and rejects unknown themes', () => {
    const dark = { ...createEmptyDocument('Dark'), theme: 'dark' }
    expect(parseMindMapText(JSON.stringify(dark), { format: 'json' }).ok).toBe(true)
    const neon = { ...createEmptyDocument('Neon'), theme: 'neon' }
    expect(parseMindMapText(JSON.stringify(neon), { format: 'json' }).ok).toBe(false)
  })

  it('keeps the theme when the engine state is read back', () => {
    const document = { ...createEmptyDocument('Dark'), theme: 'dark' as const }
    const back = engineDataToDocument(documentToEngineData(document), document)
    expect(back.theme).toBe('dark')
  })
})
