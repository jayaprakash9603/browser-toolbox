import { stringify } from 'yaml'

import type { MindMapDocument, MindMapTopic } from '../types'
import { exportOpml } from './xml'

export type ExportFormat = 'json' | 'yaml' | 'markdown' | 'text' | 'opml'

/** Features a format cannot carry. Shown to the user before a lossy export downloads. */
export type LossFeature =
  | 'layout'
  | 'theme'
  | 'relations'
  | 'notes'
  | 'tasks'
  | 'icons'
  | 'tags'
  | 'topicLinks'
  | 'images'
  | 'styles'
  | 'collapsed'
  | 'extensions'

export interface LossItem {
  feature: LossFeature
  count: number
}

export interface ExportResult {
  text: string
  mime: string
  extension: string
  losses: LossItem[]
}

const LOSSLESS: ReadonlySet<string> = new Set(['json', 'yaml'])

function countFeatures(topic: MindMapTopic, counts: Map<LossFeature, number>): void {
  const bump = (feature: LossFeature) => counts.set(feature, (counts.get(feature) ?? 0) + 1)
  if (topic.notes !== undefined) bump('notes')
  if (topic.task) bump('tasks')
  if (topic.icons?.length) bump('icons')
  if (topic.tags?.length) bump('tags')
  if (topic.link && 'topic' in topic.link) bump('topicLinks')
  if (topic.image) bump('images')
  if (topic.style) bump('styles')
  if (topic.collapsed) bump('collapsed')
  if (topic.extensions && Object.keys(topic.extensions).length > 0) bump('extensions')
  for (const child of topic.children) countFeatures(child, counts)
}

/** What a lossy format would drop from this document. Empty for JSON and YAML, which round-trip everything. */
export function lossesFor(document: MindMapDocument, format: ExportFormat | 'pdf'): LossItem[] {
  if (LOSSLESS.has(format)) return []
  const counts = new Map<LossFeature, number>()
  counts.set('layout', 1)
  if (document.theme && document.theme !== 'light') counts.set('theme', 1)
  if (document.relations?.length) counts.set('relations', document.relations.length)
  countFeatures(document.root, counts)
  // OPML carries notes (_note) and URL links (url); the PDF outline prints notes. Neither loses them.
  if (format === 'opml' || format === 'pdf') {
    counts.delete('notes')
  }
  return [...counts.entries()].map(([feature, count]) => ({ feature, count }))
}

/** Escapes characters that would start Markdown emphasis, code, links, or HTML inside a bullet. */
export function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]<>])/g, '\\$1')
}

function markdownTopic(topic: MindMapTopic, depth: number, lines: string[]): void {
  const indent = '  '.repeat(depth)
  const label =
    topic.link && 'url' in topic.link
      ? `[${escapeMarkdown(topic.text)}](${topic.link.url})`
      : escapeMarkdown(topic.text)
  lines.push(`${indent}- ${label}`)
  for (const child of topic.children) markdownTopic(child, depth + 1, lines)
}

function plainTopic(topic: MindMapTopic, depth: number, lines: string[]): void {
  const indent = '  '.repeat(depth)
  const suffix = topic.link && 'url' in topic.link ? ` (${topic.link.url})` : ''
  lines.push(`${indent}- ${topic.text}${suffix}`)
  for (const child of topic.children) plainTopic(child, depth + 1, lines)
}

export function exportDocument(document: MindMapDocument, format: ExportFormat): ExportResult {
  const losses = lossesFor(document, format)
  switch (format) {
    case 'json':
      return {
        text: `${JSON.stringify(document, null, 2)}\n`,
        mime: 'application/json',
        extension: 'json',
        losses,
      }
    case 'yaml':
      return {
        text: stringify(document, { lineWidth: 0, sortMapEntries: false }),
        mime: 'application/yaml',
        extension: 'yaml',
        losses,
      }
    case 'markdown': {
      const lines = [`# ${escapeMarkdown(document.title ?? document.root.text)}`, '']
      markdownTopic(document.root, 0, lines)
      return { text: `${lines.join('\n')}\n`, mime: 'text/markdown', extension: 'md', losses }
    }
    case 'text': {
      const lines: string[] = []
      plainTopic(document.root, 0, lines)
      return { text: `${lines.join('\n')}\n`, mime: 'text/plain', extension: 'txt', losses }
    }
    case 'opml':
      return { text: exportOpml(document), mime: 'text/x-opml', extension: 'opml', losses }
  }
}
