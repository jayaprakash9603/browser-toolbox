import { describe, expect, it } from 'vitest'

import { startPresentation } from '@/mindmap-host/navigate'
import type { TopicElement } from '@/mindmap-host/topicPatch'

describe('startPresentation', () => {
  it('turns editing off and focuses the subtree on the given topic', () => {
    const host = {
      editable: true,
      focused: [] as unknown[],
      focusNode(tpc: TopicElement) {
        this.focused.push(tpc)
      },
    }
    const el = { nodeObj: { id: 'a' } } as unknown as TopicElement
    startPresentation(host, el)
    expect(host.editable).toBe(false)
    expect(host.focused).toEqual([el])
  })
})
