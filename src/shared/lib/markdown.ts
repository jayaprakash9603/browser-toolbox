export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeHref(raw: string): string | null {
  const href = raw.replace(/&amp;/g, '&').trim()
  return /^(https?:|mailto:)/i.test(href) ? escapeHtml(href) : null
}

/** Inline markdown on already-escaped text. */
function inline(escaped: string): string {
  const codes: string[] = []
  let out = escaped.replace(/`([^`]+)`/g, (_, code: string) => {
    codes.push(`<code>${code}</code>`)
    return `\uE000${codes.length - 1}\uE001`
  })
  out = out
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label: string, href: string) => {
      const safe = safeHref(href)
      return safe ? `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>` : whole
    })
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (whole, lead: string, url: string) => {
      const safe = safeHref(url)
      return safe ? `${lead}<a href="${safe}" target="_blank" rel="noopener noreferrer">${url}</a>` : whole
    })
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_(?=\S)([^_]*?\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/g, '<u>$1</u>')
    .replace(/==(?=\S)([\s\S]*?\S)==/g, '<mark>$1</mark>')
  return out.replace(/\uE000(\d+)\uE001/g, (_, i: string) => codes[Number(i)])
}

/**
 * Small, dependency-free markdown renderer. All input is HTML-escaped before any markup is added,
 * so the output is safe for innerHTML. Checkbox items carry `data-line` so the preview can toggle them.
 */
export function markdownToHtml(markdown: string, { interactive = false } = {}): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const html: string[] = []
  let list: 'ul' | 'ol' | null = null
  let paragraph: string[] = []
  let inCode = false
  let code: string[] = []

  const flushParagraph = () => {
    if (paragraph.length) html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`)
    paragraph = []
  }
  const closeList = () => {
    if (list) html.push(`</${list}>`)
    list = null
  }
  const openList = (kind: 'ul' | 'ol') => {
    if (list !== kind) {
      closeList()
      html.push(`<${kind}>`)
      list = kind
    }
  }

  lines.forEach((raw, index) => {
    if (/^\s*```/.test(raw)) {
      if (inCode) {
        html.push(`<pre><code>${code.join('\n')}</code></pre>`)
        code = []
        inCode = false
      } else {
        flushParagraph()
        closeList()
        inCode = true
      }
      return
    }
    const line = escapeHtml(raw)
    if (inCode) {
      code.push(line)
      return
    }
    let m: RegExpExecArray | null
    if (line.trim() === '') {
      flushParagraph()
      closeList()
    } else if ((m = /^(#{1,6}) (.*)$/.exec(line))) {
      flushParagraph()
      closeList()
      html.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`)
    } else if ((m = /^\*\*(.+?)\*\*\s*$/.exec(line.trim()))) {
      flushParagraph()
      closeList()
      html.push(`<h3>${inline(m[1])}</h3>`)
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushParagraph()
      closeList()
      html.push('<hr>')
    } else if ((m = /^\s*- \[([ xX])\] (.*)$/.exec(line))) {
      flushParagraph()
      openList('ul')
      const checked = m[1] !== ' '
      const attrs = interactive ? ` data-line="${index}"` : ' disabled'
      html.push(
        `<li class="task${checked ? ' done' : ''}"><input type="checkbox"${checked ? ' checked' : ''}${attrs}> <span>${inline(m[2])}</span></li>`,
      )
    } else if ((m = /^\s*[-*+] (.*)$/.exec(line))) {
      flushParagraph()
      openList('ul')
      html.push(`<li>${inline(m[1])}</li>`)
    } else if ((m = /^\s*\d+[.)] (.*)$/.exec(line))) {
      flushParagraph()
      openList('ol')
      html.push(`<li>${inline(m[1])}</li>`)
    } else if ((m = /^&gt; ?(.*)$/.exec(line))) {
      flushParagraph()
      closeList()
      html.push(`<blockquote>${inline(m[1])}</blockquote>`)
    } else {
      closeList()
      paragraph.push(line)
    }
  })
  if (inCode) html.push(`<pre><code>${code.join('\n')}</code></pre>`)
  flushParagraph()
  closeList()
  return html.join('\n')
}

/** Strips markdown syntax for plain-text consumers (PDF, previews). */
export function markdownToPlain(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*```/.test(l))
    .map((l) =>
      l
        .replace(/^(#{1,6}) /, '')
        .replace(/^(\s*)- \[[xX]\] /, '$1☑ ')
        .replace(/^(\s*)- \[ \] /, '$1☐ ')
        .replace(/^(\s*)[-*+] /, '$1• ')
        .replace(/^> ?/, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1$2')
        .replace(/~~(.+?)~~/g, '$1')
        .replace(/==(.+?)==/g, '$1')
        .replace(/<\/?u>/g, '')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)'),
    )
    .join('\n')
}
