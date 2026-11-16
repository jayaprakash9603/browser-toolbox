import { describe, expect, it } from 'vitest'

import { libraryPathWithoutPreview } from '@/features/recorder/recordingMedia'

describe('libraryPathWithoutPreview', () => {
  it('drops preview, edit and rename query keys so reload stays on the library', () => {
    expect(libraryPathWithoutPreview('/recording.html', '?id=rec-1&rename=1')).toBe('/recording.html')
    expect(libraryPathWithoutPreview('/recording.html', '?edit=rec-2')).toBe('/recording.html')
    expect(libraryPathWithoutPreview('/recording.html', '?id=rec-1&folder=demos', '#clips')).toBe(
      '/recording.html?folder=demos#clips',
    )
  })

  it('leaves a clean library path unchanged', () => {
    expect(libraryPathWithoutPreview('/recording.html', '', '')).toBe('/recording.html')
  })
})
