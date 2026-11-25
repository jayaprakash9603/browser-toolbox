import { scoreMatch } from '@/features/search/scoreMatch'

import {
  UNAVAILABLE_CONTEXT,
  isVisible,
  resolveToolAvailability,
  type Availability,
  type AvailabilityContext,
} from './availability'
import type { ToolDefinition } from './types'

type Listener = () => void

/**
 * Every read except the `*Registered` ones only returns tools whose backend requirements are met,
 * so surfaces never need their own availability checks.
 */
class ToolRegistry {
  private tools = new Map<string, ToolDefinition>()
  private context: AvailabilityContext = UNAVAILABLE_CONTEXT
  private listeners = new Set<Listener>()
  private revision = 0
  private now: () => number = () => Date.now()

  register(tool: ToolDefinition) {
    if (this.tools.has(tool.id)) {
      throw new Error(`Duplicate tool id: ${tool.id}`)
    }
    this.tools.set(tool.id, tool)
    this.changed()
  }

  registerAll(tools: ToolDefinition[]) {
    tools.forEach((tool) => this.register(tool))
  }

  get(id: string): ToolDefinition | undefined {
    const tool = this.tools.get(id)
    return tool && this.isShown(tool) ? tool : undefined
  }

  getAll(): ToolDefinition[] {
    return [...this.tools.values()].filter((tool) => this.isShown(tool))
  }

  /** The definition even while its requirements hide it, e.g. so favorites are not pruned. */
  getRegistered(id: string): ToolDefinition | undefined {
    return this.tools.get(id)
  }

  availability(id: string): Availability | undefined {
    const tool = this.tools.get(id)
    return tool ? resolveToolAvailability(tool.requires, this.context, this.now()) : undefined
  }

  getByCategory(categoryId: string): ToolDefinition[] {
    return this.getAll().filter(
      (tool) =>
        tool.category === categoryId && (tool.status ?? 'active') !== 'disabled',
    )
  }

  search(query: string): ToolDefinition[] {
    const q = query.trim().toLowerCase()
    if (!q) return this.getAll()
    const tokens = q.split(/\s+/).filter(Boolean)
    const scored = this.getAll()
      .map((tool) => ({ tool, score: scoreToolSearch(tool, tokens, q) }))
      .filter((entry) => entry.score > 0)
    scored.sort((a, b) => b.score - a.score)
    return scored.map((entry) => entry.tool)
  }

  setAvailabilityContext(context: AvailabilityContext) {
    if (context === this.context) return
    this.context = context
    this.changed()
  }

  getAvailabilityContext(): AvailabilityContext {
    return this.context
  }

  /** Re-evaluates time-based rules (manifest expiry) and notifies subscribers. */
  refreshAvailability() {
    this.changed()
  }

  /** Bumped whenever the set of visible tools may have changed. */
  getRevision(): number {
    return this.revision
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Test seam for manifest expiry. */
  setClock(now: () => number) {
    this.now = now
    this.changed()
  }

  private isShown(tool: ToolDefinition): boolean {
    if (!tool.requires) return true
    return isVisible(resolveToolAvailability(tool.requires, this.context, this.now()))
  }

  private changed() {
    this.revision += 1
    for (const listener of [...this.listeners]) listener()
  }
}

function scoreToolSearch(
  tool: ToolDefinition,
  tokens: string[],
  fullQuery: string,
): number {
  if ((tool.status ?? 'active') === 'disabled') return 0
  const name = tool.name
  const id = tool.id.toLowerCase()
  const aliases = [...(tool.aliases ?? []), ...tool.keywords]
  const haystack = [
    name.toLowerCase(),
    tool.description.toLowerCase(),
    tool.category,
    tool.id.replace(/\./g, ' '),
    ...tool.keywords.map((keyword) => keyword.toLowerCase()),
    ...(tool.aliases ?? []).map((alias) => alias.toLowerCase()),
  ].join(' ')

  let score = scoreMatch(haystack, name, aliases, tokens, fullQuery)
  if (score > 0 && id.includes(fullQuery.trim().toLowerCase().replace(/\s+/g, '.'))) score += 20
  for (const token of tokens) {
    if (tool.keywords.some((keyword) => keyword.toLowerCase() === token)) score += 15
  }
  return score
}

export const toolRegistry = new ToolRegistry()
