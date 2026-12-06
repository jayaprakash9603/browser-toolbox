export interface PageMetadata {
  url: string
  domain: string
  title: string
  description: string
  siteName: string
  image: string | null
  favicon: string | null
}

const MAX_TITLE = 200
const MAX_DESCRIPTION = 400

function clean(value: string | null | undefined, max: number): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function absolute(value: string | null | undefined, base: string): string | null {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim(), base)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

/**
 * Reads the title, description, site name, preview image and favicon a page declares in its HTML
 * (Open Graph, Twitter and standard meta tags). Missing fields fall back to the URL's own parts.
 */
export function parseLinkMetadata(html: string | null, pageUrl: string): PageMetadata {
  const url = new URL(pageUrl)
  const domain = url.hostname
  const doc = html ? new DOMParser().parseFromString(html, 'text/html') : null

  const meta = (...keys: string[]): string | null => {
    if (!doc) return null
    for (const key of keys) {
      const node = doc.querySelector(`meta[property="${key}"], meta[name="${key}"]`)
      const content = node?.getAttribute('content')?.trim()
      if (content) return content
    }
    return null
  }

  const iconHref =
    doc?.querySelector('link[rel~="icon"][href]')?.getAttribute('href') ??
    doc?.querySelector('link[rel~="apple-touch-icon"][href]')?.getAttribute('href')

  return {
    url: url.href,
    domain,
    title: clean(meta('og:title', 'twitter:title') ?? doc?.title ?? '', MAX_TITLE) || domain,
    description: clean(
      meta('description', 'og:description', 'twitter:description'),
      MAX_DESCRIPTION,
    ),
    siteName: clean(meta('og:site_name'), 80) || domain,
    image: absolute(meta('og:image', 'twitter:image'), url.href),
    favicon: absolute(iconHref, url.href) ?? `${url.origin}/favicon.ico`,
  }
}
