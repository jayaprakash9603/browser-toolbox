import { describe, expect, it } from 'vitest'

import { buildHostFrameClipPath } from '@/core/link-preview/hostFrameClip'

describe('buildHostFrameClipPath', () => {
  it('returns the full frame when there is no open menu', () => {
    expect(buildHostFrameClipPath(400, 300, null)).toBe("path('M0 0H400V300H0Z')")
  })

  it('cuts an opposite-winding hole for an open menu rectangle', () => {
    expect(
      buildHostFrameClipPath(400, 300, { left: 10, top: 20, width: 100, height: 50 }),
    ).toBe("path('M0 0H400V300H0Z M10 20V70H110V20Z')")
  })

  it('ignores empty menu rectangles', () => {
    expect(buildHostFrameClipPath(400, 300, { left: 10, top: 20, width: 0, height: 50 })).toBe(
      "path('M0 0H400V300H0Z')",
    )
  })
})
