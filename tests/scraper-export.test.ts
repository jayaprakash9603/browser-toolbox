import { describe, expect, it } from 'vitest'
import { unzipSync } from 'fflate'

import { exportScrapeCsv, exportScrapeJson, exportScrapeTsv, exportScrapeXlsx, type ScrapeColumn } from '@/core/scraper'

const columns: ScrapeColumn[] = [
  { key: 'a', label: 'Name', relativeSelector: 'span', attr: 'text' },
]

describe('scraper export', () => {
  it('csv has bom and formula guard', () => {
    const csv = exportScrapeCsv([{ a: '=1+1' }], columns)
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain("'=1+1")
  })

  it('xlsx contains sheet xml', () => {
    const zip = exportScrapeXlsx([{ a: 'hi' }], columns)
    const files = unzipSync(zip)
    const sheet = files['xl/worksheets/sheet1.xml']
    expect(sheet).toBeDefined()
    const text = new TextDecoder().decode(sheet)
    expect(text).toContain('hi')
  })

  it('json and tsv use column labels and skip hidden unless requested', () => {
    const cols: ScrapeColumn[] = [
      { key: 'a', label: 'Name', relativeSelector: 'span', attr: 'text' },
      { key: 'b', label: 'Secret', relativeSelector: 'span', attr: 'text', hidden: true },
    ]
    const rows = [{ a: 'Ada', b: 'hidden' }]
    const json = JSON.parse(exportScrapeJson(rows, cols)) as Array<Record<string, string>>
    expect(json[0]).toEqual({ Name: 'Ada' })
    const withHidden = JSON.parse(exportScrapeJson(rows, cols, 2, { includeHidden: true })) as Array<
      Record<string, string>
    >
    expect(withHidden[0]?.Secret).toBe('hidden')
    const tsv = exportScrapeTsv(rows, cols)
    expect(tsv).toContain('Name')
    expect(tsv).toContain('Ada')
    expect(tsv).not.toContain('Secret')
    const csvNoHeaders = exportScrapeCsv(rows, cols, { includeHeaders: false })
    expect(csvNoHeaders).not.toContain('Name')
    expect(csvNoHeaders).toContain('Ada')
  })
})
