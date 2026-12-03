import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import {
  base64ToBytes,
  buildHtmlArchive,
  buildZip,
  bytesToBase64,
  collectSameOriginAssets,
  decodeText,
  isHtmlPageLink,
  pageUrlAliases,
  pageZipPathForUrl,
  relativeZipPath,
  safeZipPath,
  enrichLinkLabelsWithPageTitles,
  parseHtmlDocumentTitle,
  scanAnchorList,
  textEncoder,
  zipFileName,
} from '@/core/engines/htmlArchive'

const BASE = 'https://reports.example.com/run-1/index.html'

describe('htmlArchive engine', () => {
  it('filters html page links on same origin', () => {
    expect(isHtmlPageLink('report-feature_1.html', BASE)).toBe(true)
    expect(isHtmlPageLink('https://evil.com/x.html', BASE)).toBe(false)
    expect(isHtmlPageLink('javascript:void(0)', BASE)).toBe(false)
    expect(isHtmlPageLink('style.css', BASE)).toBe(false)
  })

  it('scans anchor list like cucumber index tables', () => {
    const anchors = [
      { href: 'report-feature_2366870797.html', label: 'FSC_Fallout_TC_06' },
      { href: 'report-feature_1_559416334.html', label: 'FSC_Fallout_TC_07' },
      { href: 'https://other.example.com/x.html', label: 'External' },
    ]
    const entries = scanAnchorList(anchors, BASE, { htmlOnly: true, sameFolderOnly: true })
    expect(entries).toHaveLength(2)
    expect(entries.map((entry) => entry.filename)).toEqual(
      expect.arrayContaining([
        'report-feature_2366870797.html',
        'report-feature_1_559416334.html',
      ]),
    )
  })

  it('collects same-origin assets from html', () => {
    const html =
      '<link rel="stylesheet" href="assets/style.css"><script src="/run-1/app.js"></script><img src="pic.png">'
    const assets = collectSameOriginAssets(html, BASE)
    expect(assets.length).toBeGreaterThanOrEqual(2)
  })

  it('computes relative zip paths', () => {
    expect(relativeZipPath('index.html', 'css/app.css')).toBe('css/app.css')
    expect(relativeZipPath('css/app.css', 'fonts/a.woff')).toBe('../fonts/a.woff')
    expect(relativeZipPath('css/app.css', 'css/b.png')).toBe('b.png')
  })

  it('bundles pages with their css, nested css assets and root-relative refs', async () => {
    const root = 'https://ci.example.com/job/1/cucumber-html-reports/'
    const files: Record<string, string> = {
      [`${root}overview-features.html`]:
        '<link href="css/app.css" rel="stylesheet"><script src="/job/1/cucumber-html-reports/js/app.js"></script>' +
        '<a href="report-feature_1.html#top">f1</a><a href="https://ci.example.com/jenkins">jenkins</a>',
      [`${root}report-feature_1.html`]: '<link href="css/app.css?v=2" rel="stylesheet">',
      [`${root}css/app.css`]: '@font-face{src:url("../fonts/a.woff2")} .x{background:url(img/bg.png)}',
      [`${root}fonts/a.woff2`]: 'FONT',
      [`${root}css/img/bg.png`]: 'PNG',
      [`${root}js/app.js`]: 'console.log(1)',
    }
    const result = await buildHtmlArchive(
      {
        rootPageUrl: `${root}overview-features.html`,
        pageUrls: [`${root}overview-features.html`, `${root}report-feature_1.html`],
        includeAssets: true,
      },
      { loadBytes: async (url) => (url in files ? textEncoder(files[url]) : null) },
    )

    const entries = unzipSync(result.zipBytes)
    expect(Object.keys(entries).sort()).toEqual([
      'css/app.css',
      'css/img/bg.png',
      'fonts/a.woff2',
      'js/app.js',
      'overview-features.html',
      'report-feature_1.html',
    ])
    const overview = decodeText(entries['overview-features.html'])
    expect(overview).toContain('href="css/app.css"')
    expect(overview).toContain('src="js/app.js"')
    expect(overview).toContain('href="report-feature_1.html#top"')
    expect(overview).toContain('href="https://ci.example.com/jenkins"')
    expect(decodeText(entries['report-feature_1.html'])).toContain('href="css/app.css"')
    expect(decodeText(entries['css/app.css'])).toContain('url("../fonts/a.woff2")')
    expect(result.stats).toMatchObject({ pages: 2, assets: 4, missing: 0 })
  })

  it('bundles 300 pages and reports progress through every phase', async () => {
    const root = 'https://ci.example.com/r/'
    const pageUrls = Array.from({ length: 300 }, (_, index) => `${root}report-${index}.html`)
    const phases = new Set<string>()
    let lastPages = 0
    const result = await buildHtmlArchive(
      {
        rootPageUrl: pageUrls[0],
        pageUrls,
        includeAssets: true,
        onProgress: (progress) => {
          phases.add(progress.phase)
          if (progress.phase === 'pages') lastPages = progress.done
        },
      },
      {
        loadBytes: async (url) =>
          textEncoder(url.endsWith('.css') ? 'body{}' : '<link rel="stylesheet" href="css/app.css">'),
      },
    )
    expect(result.stats).toMatchObject({ pages: 300, assets: 1, missing: 0 })
    expect(lastPages).toBe(300)
    expect([...phases]).toEqual(['pages', 'assets', 'zip'])
    expect(Object.keys(unzipSync(result.zipBytes))).toHaveLength(301)
  })

  it('saves extensionless routes and folders as html files', () => {
    const root = 'https://site.example.com/'
    expect(pageZipPathForUrl('https://site.example.com/about', root, '/')).toBe('about.html')
    expect(pageZipPathForUrl('https://site.example.com/docs/', root, '/')).toBe('docs/index.html')
    expect(pageZipPathForUrl('https://site.example.com/', root, '/')).toBe('index.html')
    expect(pageZipPathForUrl('https://site.example.com/a/b.html', root, '/')).toBe('a/b.html')
    expect(pageUrlAliases('https://site.example.com/docs/')).toEqual([
      'https://site.example.com/docs/index.html',
      'https://site.example.com/docs/index.htm',
      'https://site.example.com/docs',
    ])
    expect(pageUrlAliases('https://site.example.com/about')).toEqual([
      'https://site.example.com/about/',
      'https://site.example.com/about/index.html',
    ])
  })

  it('links crawled routes to each other offline and adds an entry page', async () => {
    const origin = 'https://site.example.com'
    const html: Record<string, string> = {
      [`${origin}/guide/start`]: '<a href="/docs">docs</a><a href="/docs/index.html">again</a><a href="/pricing">p</a>',
      [`${origin}/docs/`]: '<a href="../guide/start">back</a>',
    }
    const result = await buildHtmlArchive(
      {
        rootPageUrl: `${origin}/guide/start`,
        pageUrls: Object.keys(html),
        includeAssets: false,
        rootDir: '/',
        entryRedirect: true,
      },
      { loadBytes: async (url) => (url in html ? textEncoder(html[url]) : null) },
    )
    const entries = unzipSync(result.zipBytes)
    expect(Object.keys(entries).sort()).toEqual(['docs/index.html', 'guide/start.html', 'index.html'])
    const start = decodeText(entries['guide/start.html'])
    expect(start).toContain('href="../docs/index.html"')
    expect(start).not.toContain('href="/docs/index.html"')
    expect(start).toContain('href="https://site.example.com/pricing"')
    expect(decodeText(entries['docs/index.html'])).toContain('href="../guide/start.html"')
    expect(decodeText(entries['index.html'])).toContain('url=guide/start.html')
  })

  it('parses document title from html', () => {
    expect(parseHtmlDocumentTitle('<html><title>  My Report  </title></html>')).toBe('My Report')
    expect(parseHtmlDocumentTitle('<html><head></head></html>')).toBe('')
  })

  it('enriches link labels from linked page titles', async () => {
    const base = 'https://ci.example.com/r/index.html'
    const entries = scanAnchorList(
      [{ href: 'report-a.html', label: 'anchor text' }],
      base,
      { htmlOnly: true, sameFolderOnly: true },
    )
    const enriched = await enrichLinkLabelsWithPageTitles(entries, async (url) =>
      url.endsWith('report-a.html') ? '<title>Feature: Login</title>' : null,
    )
    expect(enriched[0].label).toBe('Feature: Login')
  })

  it('reports each page as titles are fetched', async () => {
    const base = 'https://ci.example.com/r/index.html'
    const entries = scanAnchorList(
      [
        { href: 'report-a.html', label: 'a' },
        { href: 'report-b.html', label: 'b' },
      ],
      base,
      { htmlOnly: true, sameFolderOnly: true },
    )
    const seen: string[] = []
    await enrichLinkLabelsWithPageTitles(
      entries,
      async (url) => `<title>${url.includes('report-a') ? 'Alpha' : 'Beta'}</title>`,
      2,
      (entry, done, total) => {
        seen.push(`${done}/${total}:${entry.label}`)
      },
    )
    expect(seen).toHaveLength(2)
    expect(seen[0]?.startsWith('1/2:')).toBe(true)
    expect(seen[1]?.startsWith('2/2:')).toBe(true)
    expect(seen.some((item) => item.endsWith('Alpha'))).toBe(true)
    expect(seen.some((item) => item.endsWith('Beta'))).toBe(true)
  })

  it('names zips after the page title like chrome save-as', () => {
    const url = 'https://ci.example.com/r/overview-features.html'
    expect(zipFileName('Cucumber Reports (no 1764) - Features Overview', url)).toBe(
      'Cucumber Reports (no 1764) - Features Overview.zip',
    )
    expect(zipFileName('Run: 12 / "nightly"?', url, ' (8 pages)')).toBe('Run_ 12 _ _nightly_ (8 pages).zip')
    expect(zipFileName('   ', url)).toBe('overview-features.zip')
  })

  it('round-trips zip bytes through base64', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255])
    expect([...base64ToBytes(bytesToBase64(bytes))]).toEqual([...bytes])
  })

  it('sanitizes zip paths and builds archive', () => {
    expect(() => safeZipPath('../secret.txt')).toThrow()
    const files = new Map<string, Uint8Array>([['index.html', textEncoder('<html></html>')]])
    const zip = buildZip(files)
    expect(zip.byteLength).toBeGreaterThan(0)
    expect(decodeText(files.get('index.html')!)).toContain('html')
  })
})
