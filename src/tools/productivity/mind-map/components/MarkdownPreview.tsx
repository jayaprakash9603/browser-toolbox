import type { ReactNode } from 'react'

import { parseMarkdown, type Block, type Inline } from '@/core/mindmap/markdown'

/**
 * Renders the Markdown subset as React elements. Text goes through React's escaping; links exist only
 * when the parser accepted their target. No HTML string is ever built or injected.
 */
function renderInline(runs: Inline[]): ReactNode[] {
  return runs.map((run, index) => {
    switch (run.type) {
      case 'text':
        return <span key={index}>{run.value}</span>
      case 'strong':
        return <strong key={index}>{run.value}</strong>
      case 'em':
        return <em key={index}>{run.value}</em>
      case 'code':
        return (
          <code key={index} className="rounded bg-muted px-1 font-mono text-xs">
            {run.value}
          </code>
        )
      case 'link':
        return (
          <a
            key={index}
            href={run.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="underline"
          >
            {run.label}
          </a>
        )
    }
  })
}

function renderBlock(block: Block, index: number): ReactNode {
  switch (block.type) {
    case 'heading': {
      const className = 'font-semibold'
      if (block.level === 1)
        return (
          <h3 key={index} className={`${className} text-base`}>
            {renderInline(block.inlines)}
          </h3>
        )
      if (block.level === 2)
        return (
          <h4 key={index} className={`${className} text-sm`}>
            {renderInline(block.inlines)}
          </h4>
        )
      return (
        <h5 key={index} className={`${className} text-sm`}>
          {renderInline(block.inlines)}
        </h5>
      )
    }
    case 'paragraph':
      return <p key={index}>{renderInline(block.inlines)}</p>
    case 'list': {
      const items = block.items.map((item, itemIndex) => (
        <li key={itemIndex}>{renderInline(item)}</li>
      ))
      return block.ordered ? (
        <ol key={index} className="list-decimal pl-5">
          {items}
        </ol>
      ) : (
        <ul key={index} className="list-disc pl-5">
          {items}
        </ul>
      )
    }
    case 'quote':
      return (
        <blockquote key={index} className="border-l-2 pl-3 text-muted-foreground">
          {block.blocks.map(renderBlock)}
        </blockquote>
      )
    case 'code':
      return (
        <pre key={index} className="overflow-auto rounded bg-muted p-2 font-mono text-xs">
          <code>{block.value}</code>
        </pre>
      )
  }
}

export function MarkdownPreview({ source }: { source: string }) {
  const blocks = parseMarkdown(source)
  if (blocks.length === 0) return null
  return <div className="space-y-2 text-sm">{blocks.map(renderBlock)}</div>
}
