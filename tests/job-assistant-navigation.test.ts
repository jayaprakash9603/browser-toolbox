import { describe, expect, it } from 'vitest'

import {
  JA_TABS,
  isJaAppTab,
  isJaProfileTab,
  primaryFromTab,
  tabForPrimary,
  type JaTabId,
} from '@/tools/career/job-assistant/layout/navigation'

describe('Job Assistant tab mapping', () => {
  it('maps pipeline, list, and review onto the Applications primary tab', () => {
    expect(primaryFromTab('pipeline')).toBe('applications')
    expect(primaryFromTab('list')).toBe('applications')
    expect(primaryFromTab('review')).toBe('applications')
    expect(isJaAppTab('pipeline')).toBe(true)
    expect(isJaAppTab('discovery')).toBe(false)
  })

  it('maps profile and settings onto the Profile primary tab', () => {
    expect(primaryFromTab('profile')).toBe('profile')
    expect(primaryFromTab('settings')).toBe('profile')
    expect(isJaProfileTab('settings')).toBe(true)
  })

  it('keeps discovery, insights, and assistant as their own primary tabs', () => {
    expect(primaryFromTab('discovery')).toBe('discovery')
    expect(primaryFromTab('dashboard')).toBe('dashboard')
    expect(primaryFromTab('assistant')).toBe('assistant')
  })

  it('preserves the current Applications sub-tab when re-selecting Applications', () => {
    expect(tabForPrimary('applications', 'list')).toBe('list')
    expect(tabForPrimary('applications', 'review')).toBe('review')
    expect(tabForPrimary('applications', 'discovery')).toBe('pipeline')
  })

  it('preserves the current Profile sub-tab when re-selecting Profile', () => {
    expect(tabForPrimary('profile', 'settings')).toBe('settings')
    expect(tabForPrimary('profile', 'pipeline')).toBe('profile')
  })

  it('keeps every historical deep-link tab id', () => {
    const expected: JaTabId[] = [
      'pipeline',
      'list',
      'review',
      'discovery',
      'dashboard',
      'assistant',
      'profile',
      'settings',
    ]
    expect([...JA_TABS]).toEqual(expected)
  })
})
