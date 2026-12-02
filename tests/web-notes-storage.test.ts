import { beforeEach, describe, expect, it } from 'vitest'

import { createComment } from '@/core/webNotes/comments'
import { parseExportPayload } from '@/core/webNotes/export'
import {
  clearPageComments,
  isQuotaError,
  loadPageRecord,
  loadWebNoteSettings,
  resolvePageContext,
  updateWebNoteSettings,
  upsertPageComments,
} from '@/core/webNotes/storage'
import { resetChromeMockStorage } from './setup'

const author = { id: 'local', name: 'You', initials: 'Y' }

describe('web notes storage', () => {
  beforeEach(() => resetChromeMockStorage())

  it('persists settings independently of comments', async () => {
    await updateWebNoteSettings((current) => ({ ...current, enabled: false, highlightColor: '#FFF4CE' }))
    const settings = await loadWebNoteSettings()
    expect(settings.enabled).toBe(false)
    expect(settings.highlightColor).toBe('#FFF4CE')
    await updateWebNoteSettings((current) => ({ ...current, authorName: 'Alex' }))
    expect((await loadWebNoteSettings()).authorName).toBe('Alex')
  })

  it('stores comments per page and restores them', async () => {
    const context = await resolvePageContext('https://example.com/blog/react?utm_source=x', 'React')
    expect(context).toBeTruthy()
    const created = createComment({
      pageId: context!.page.id,
      type: 'text',
      content: 'Important concept',
      selectedText: 'React is a JavaScript library',
      author,
    })
    await upsertPageComments(context!.page, (comments) => [...comments, created])
    const loaded = await loadPageRecord(context!.page.id)
    expect(loaded?.comments).toHaveLength(1)
    expect(loaded?.comments[0]?.content).toBe('Important concept')
  })

  it('does not delete comments when the feature is disabled', async () => {
    const context = await resolvePageContext('https://example.com/a', 'A')
    await upsertPageComments(context!.page, (comments) => [
      ...comments,
      createComment({ pageId: context!.page.id, type: 'location', content: 'Stay', author }),
    ])
    await updateWebNoteSettings((current) => ({ ...current, enabled: false }))
    const loaded = await loadPageRecord(context!.page.id)
    expect(loaded?.comments).toHaveLength(1)
  })

  it('clears only the current page', async () => {
    const a = await resolvePageContext('https://example.com/a', 'A')
    const b = await resolvePageContext('https://example.com/b', 'B')
    await upsertPageComments(a!.page, () => [
      createComment({ pageId: a!.page.id, type: 'text', content: 'A', author }),
    ])
    await upsertPageComments(b!.page, () => [
      createComment({ pageId: b!.page.id, type: 'text', content: 'B', author }),
    ])
    await clearPageComments(a!.page.id)
    expect(await loadPageRecord(a!.page.id)).toBeNull()
    expect((await loadPageRecord(b!.page.id))?.comments).toHaveLength(1)
  })

  it('rejects invalid import payloads', () => {
    expect(parseExportPayload('{not json')).toBeNull()
    expect(parseExportPayload({ version: 1, pages: [{ page: {}, comments: [{}] }] })).toEqual({
      version: 1,
      exportedAt: expect.any(Number),
      settings: undefined,
      pages: [],
    })
  })

  it('detects quota errors', () => {
    expect(isQuotaError(new Error('QUOTA_BYTES quota exceeded'))).toBe(true)
    expect(isQuotaError(new Error('network'))).toBe(false)
  })

  it('keeps domain notes on a different record than page comments', async () => {
    const context = await resolvePageContext('https://docs.example.com/guide', 'Guide')
    await upsertPageComments(context!.page, () => [
      createComment({ pageId: context!.page.id, type: 'text', content: 'Page', author }),
    ])
    await upsertPageComments(context!.domainPage, () => [
      createComment({ pageId: context!.domainPage.id, type: 'general', content: 'Domain', author }),
    ])
    const page = await loadPageRecord(context!.page.id)
    const domain = await loadPageRecord(context!.domainPage.id)
    expect(page?.comments[0]?.type).toBe('text')
    expect(domain?.comments[0]?.type).toBe('general')
    expect(page?.page.id).not.toBe(domain?.page.id)
  })
})
