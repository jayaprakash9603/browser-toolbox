import { ArrowRightIcon, ArrowUpRightIcon, LayersIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getHomeWorkbenchGroups } from '@/app/pages/home/homeConfig'
import { useToolRegistryVersion } from '@/features/backend/hooks'
import { Link } from '@/app/router'
import type { ToolDefinition } from '@/core/registry'
import { useToolLabels } from '@/shared/hooks/useToolLabels'

import './home-tool-sections.css'

type WorkbenchGroup = ReturnType<typeof getHomeWorkbenchGroups>[number]

export function HomeToolSections() {
  const { t } = useTranslation()
  const toolRegistryRevision = useToolRegistryVersion()
  const groups = useMemo(() => getHomeWorkbenchGroups(), [toolRegistryRevision])
  const total = groups.reduce((count, group) => count + group.tools.length, 0)

  return (
    <div id="all-tools" className="home-workbenches mb-[var(--density-section-gap)] scroll-mt-4">
      {groups.map((group) => (
        <HomeWorkbench key={group.id} group={group} />
      ))}
      <Link to="/tools" className="home-library-link">
        {t('home.browseAllTools', { count: total })}
        <ArrowRightIcon className="size-4" aria-hidden />
      </Link>
    </div>
  )
}

function HomeWorkbench({ group }: { group: WorkbenchGroup }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const [deckOpen, setDeckOpen] = useState(true)
  const isDesign = group.id === 'design-accessibility'
  const Icon = group.icon
  const name = t(`home.workbenches.${group.id}.name`, {
    defaultValue: t(`categories.${group.id}.name`, { defaultValue: group.name }),
  })
  const description = t(`home.workbenches.${group.id}.description`, {
    defaultValue: t(`categories.${group.id}.description`, { defaultValue: group.description }),
  })
  const headingId = `home-suite-${group.id}`
  const tools = [...group.tools, ...group.shortcuts]

  return (
    <section
      aria-labelledby={headingId}
      className="home-tool-suite"
      data-suite={group.id}
      data-deck={deckOpen ? 'open' : 'closed'}
    >
      <header className="home-suite-heading">
        <span className="home-suite-emblem">
          <Icon aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 id={headingId} className="text-[13px] font-semibold leading-5">
              {name}
            </h2>
            <span className="home-suite-count">{t('home.toolCount', { count: tools.length })}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </header>

      <div className="home-suite-stage">
        {isDesign && (
          <button
            type="button"
            className="home-deck-toggle"
            aria-expanded={deckOpen}
            aria-controls={`${headingId}-tools`}
            onClick={() => setDeckOpen((open) => !open)}
          >
            <LayersIcon className="size-4" aria-hidden />
            {deckOpen
              ? t('home.workbenches.stackCards')
              : t('home.workbenches.spreadCards', { count: tools.length })}
          </button>
        )}
        <motion.ul
          id={`${headingId}-tools`}
          className="home-suite-tools"
          inert={isDesign && !deckOpen}
          aria-hidden={isDesign && !deckOpen ? true : undefined}
          initial={false}
          animate={
            isDesign ? { height: deckOpen ? 'auto' : 0, opacity: deckOpen ? 1 : 0 } : undefined
          }
          transition={{ duration: reduce ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={isDesign ? { overflow: 'clip' } : undefined}
        >
          {tools.map((tool, index) => (
            <li key={tool.id} className="home-suite-item" data-tool={tool.id}>
              <WorkbenchTool tool={tool} index={index} />
            </li>
          ))}
        </motion.ul>
      </div>
    </section>
  )
}

function WorkbenchTool({ tool, index }: { tool: ToolDefinition; index: number }) {
  const { name, description } = useToolLabels(tool)
  const Icon = tool.icon

  return (
    <Link to={tool.route} title={description} className="home-suite-link">
      <span className="home-tool-art" aria-hidden>
        <span className="home-tool-halo" />
        <Icon className="home-tool-glyph" />
      </span>
      <span className="home-tool-name">{name}</span>
      <span className="home-tool-index" aria-hidden>
        {String(index + 1).padStart(2, '0')}
      </span>
      <ArrowUpRightIcon className="home-tool-arrow" aria-hidden />
    </Link>
  )
}
