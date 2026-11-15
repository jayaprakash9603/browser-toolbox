import { describe, expect, it } from 'vitest'

import { describeBrowser, describeOs, formatFileSize } from '@/core/support/diagnostics'

describe('issue report diagnostics', () => {
  it('names Chrome, Edge, and the OS from a user-agent string', () => {
    const chrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.6367.91 Safari/537.36'
    expect(describeBrowser(chrome)).toBe('Chrome 124.0.6367.91')
    expect(describeOs(chrome)).toBe('Windows 10/11')
    expect(
      describeBrowser(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
      ),
    ).toMatch(/^Microsoft Edge/)
    expect(describeOs('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1)')).toBe('macOS')
  })

  it('formats attachment sizes for the report', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(1_572_864)).toBe('1.5 MB')
  })
})
