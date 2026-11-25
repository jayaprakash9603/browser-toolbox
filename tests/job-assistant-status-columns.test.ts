import { describe, expect, it } from 'vitest'

import { kanbanColumnForStatus } from '@/tools/career/job-assistant/statusColumns'

describe('kanbanColumnForStatus', () => {
  it('maps pipeline statuses onto visible columns', () => {
    expect(kanbanColumnForStatus('saved')).toBe('saved')
    expect(kanbanColumnForStatus('interviewing')).toBe('interviewing')
    expect(kanbanColumnForStatus('screening')).toBe('applied')
    expect(kanbanColumnForStatus('accepted')).toBe('offer')
    expect(kanbanColumnForStatus('ghosted')).toBe('rejected')
    expect(kanbanColumnForStatus('unknown')).toBe('saved')
  })
})