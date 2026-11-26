#!/usr/bin/env node
/**
 * Codebase-to-RAG Knowledge Generator for Browser Tool Box (One Panel).
 *
 * Runs automatic codebase discovery (`scripts/rag/discover.mjs`), combines AST facts
 * with curated navigation/user-guide/workflow overlays, and writes retrieval-optimized
 * Markdown documents with YAML frontmatter under `rag_knowledge/`.
 *
 * Usage:
 *   node scripts/rag/generate-knowledge.mjs [--out rag_knowledge]
 */

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { discoverCodebase, REPO_ROOT } from './discover.mjs'
import { buildPlatformDocuments } from './overlays/guides.mjs'
import { TOOL_OVERLAYS } from './overlays/tools.mjs'
import {
  HOME_POPULAR_TOOL_IDS,
  HOME_QUICK_ACTION_IDS,
  resolveHomeWorkbench,
} from './homeWorkbenches.mjs'

function yamlScalar(v) {
  if (typeof v === 'boolean' || typeof v === 'number') return String(v)
  const s = String(v)
  if (s === '' || /[:#[\]{},&*!|>'"%@`\n]/.test(s) || /^\s|\s$/.test(s)) {
    return JSON.stringify(s)
  }
  return s
}

function renderFrontmatter(meta) {
  const lines = ['---']
  for (const [key, val] of Object.entries(meta)) {
    if (val === undefined || val === null) continue
    if (Array.isArray(val)) {
      if (val.length === 0) continue
      lines.push(`${key}:`)
      for (const item of val) {
        lines.push(`  - ${yamlScalar(item)}`)
      }
    } else {
      lines.push(`${key}: ${yamlScalar(val)}`)
    }
  }
  lines.push('---', '')
  return lines.join('\n')
}

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

function buildAutoNavigationSteps(tool, toolsById, sections) {
  const steps = []
  steps.push(
    'Open **One Panel** by clicking the extension toolbar icon (opens the Chrome Side Panel, Firefox Sidebar, or an extension tab).',
  )

  const whereParts = []
  const workbench = resolveHomeWorkbench(tool, sections)
  if (workbench) {
    let homeHint = `scroll Home (\`#/\`) to the **${workbench.name}** workbench`
    if (workbench.id === 'design-accessibility') {
      homeHint +=
        ' (color swatch ribbon); if tools are stacked, click **Spread N tool cards** to reveal the grid'
    }
    whereParts.push(homeHint)
  }
  if (HOME_POPULAR_TOOL_IDS.has(tool.id)) {
    whereParts.push('the **Popular tools** row near the top of Home')
  }
  if (HOME_QUICK_ACTION_IDS.has(tool.id)) {
    whereParts.push('the **Quick actions** row on Home')
  }
  if (tool.workspace?.isChild) {
    const hub = toolsById.get(tool.workspace.id)
    whereParts.push(
      `the **${tool.workspace.viewLabel || tool.name}** tab inside the **${hub?.name || tool.workspace.id}** workspace (\`#${hub?.route || tool.route}\`)`,
    )
  }
  const searchHints = [tool.name, ...(tool.aliases || []).slice(0, 2), ...(tool.keywords || []).slice(0, 2)]
    .filter(Boolean)
    .map((s) => `\`${s}\``)
    .join(', ')
  whereParts.push(`the **Command Palette** (\`Ctrl+K\` / \`Cmd+K\`, search ${searchHints})`)
  whereParts.push(`the direct tool route \`#${tool.route}\``)
  whereParts.push(
    `**All Tools** (\`#/tools\`) and filter by **${tool.categoryName}** (prefer this over raw category hash URLs)`,
  )

  steps.push(`Open **${tool.name}** via ${whereParts.join('; or ')}.`)

  if (tool.requires?.backend) {
    steps.push(
      `Sign in to your configured local backend (\`Settings -> Backend\`) and ensure required module/capability (\`${tool.requires.capability || tool.requires.featureFlag || 'backend'}\`) is enabled.`,
    )
  }
  if (tool.capabilities.includes('PAGE_ACCESS') || tool.capabilities.includes('CONTENT_SCRIPT')) {
    steps.push(
      'Make sure your active browser tab is a normal `http://` or `https://` web page. If the **Site Access Bar** appears at the top of the tool, click **Grant access** so the extension can read or interact with the active page.',
    )
  }
  if (tool.permissions.length > 0) {
    steps.push(
      `Grant optional browser permission(s) when prompted: ${tool.permissions.map((p) => `\`${p}\``).join(', ')}.`,
    )
  }

  const ins = tool.inspection
  if (ins.tabs.length > 0) {
    const tabList = ins.tabs.map((t) => `**${t.label}** (\`?tab=${t.id}\`)`).join(', ')
    steps.push(`Choose a mode or sub-view using the tool tabs: ${tabList}.`)
  }
  if (ins.inputs.length > 0) {
    const sampleInputs = ins.inputs.slice(0, 5).map((i) => `"${i}"`).join(', ')
    steps.push(`Provide or paste your input into the available controls (e.g., ${sampleInputs}).`)
  }
  if (ins.buttons.length > 0) {
    const sampleButtons = ins.buttons.slice(0, 6).map((b) => `**${b}**`).join(', ')
    steps.push(`Run actions using the toolbar/panel controls such as ${sampleButtons}.`)
  }
  if (ins.exportsAndFormats.length > 0) {
    steps.push(
      `Copy or export your output using the supported formats: ${ins.exportsAndFormats.join(', ')}.`,
    )
  }
  if (tool.shortcut) {
    steps.push(`Keyboard shortcut: \`${tool.shortcut}\` (customizable in Settings or browser extension shortcuts).`)
  }
  return steps
}

function buildToolDoc(tool, d, toolsById) {
  const overlay = TOOL_OVERLAYS[tool.id] || null
  const ins = tool.inspection
  const backendMod = tool.backendModule
    ? d.backend.modules.find((m) => m.info.id === tool.backendModule) || null
    : null
  const backendEndpoints = backendMod
    ? d.openapi.endpoints.filter(
        (ep) =>
          ep.tags.includes(backendMod.info.id) ||
          (backendMod.info.api_prefix && ep.path.startsWith(`/api/v1/${backendMod.info.api_prefix}`)),
      )
    : []
  const backendTables = backendMod
    ? d.backend.tables.filter((t) => t.owner === backendMod.info.id)
    : []

  const relatedTools = new Set()
  if (tool.workspace) {
    for (const sid of tool.workspace.siblingToolIds) relatedTools.add(sid)
  }
  for (const other of d.tools) {
    if (other.id === tool.id) continue
    if (other.category === tool.category && relatedTools.size < 8) relatedTools.add(other.id)
  }

  const howToSteps = overlay?.howToUse || buildAutoNavigationSteps(tool, toolsById, d.sections)
  const homeWorkbench = resolveHomeWorkbench(tool, d.sections)
  const sourceFiles = [
    ...new Set([
      tool.registryFile,
      ...(tool.contributionFile ? [tool.contributionFile] : []),
      ...(tool.entryFile ? [tool.entryFile] : []),
      ...ins.sourceFiles.filter((f) => f !== tool.entryFile).slice(0, 12),
      ...ins.backgroundHandlers.slice(0, 5),
    ]),
  ]

  const implementationStatus =
    overlay?.implementationStatus || (tool.status === 'disabled' ? 'disabled' : 'implemented')

  const availability = tool.requires?.backend
    ? `Requires connected local/self-hosted FastAPI backend${tool.requires.auth ? ` (auth: \`${tool.requires.auth}\`)` : ''}${tool.requires.capability ? `, capability \`${tool.requires.capability}\`` : ''}${tool.requires.featureFlag ? `, feature flag \`${tool.requires.featureFlag}\`` : ''}.`
    : 'Built-in local browser tool (works offline inside One Panel with no backend required).'

  const sections = []

  sections.push(`# ${tool.name} (\`${tool.id}\`)`)
  sections.push('')
  sections.push(`## Tool Identity`)
  sections.push(`- **Tool ID**: \`${tool.id}\``)
  sections.push(`- **Tool Name**: ${tool.name}`)
  sections.push(`- **Category**: ${tool.categoryName} (\`${tool.category}\`)`)
  sections.push(
    `- **Home Workbench (UI label on \`#/\`)**: ${homeWorkbench ? `**${homeWorkbench.name}** (\`${homeWorkbench.id}\`)` : tool.sectionName || 'See All Tools'}${tool.homeSection === 'career' ? ' — **Career** section when backend Job Assistant is enabled' : ''}`,
  )
  sections.push(`- **Route**: \`#${tool.route}\`${tool.legacyRoutes.length ? ` (legacy redirects: ${tool.legacyRoutes.map((r) => `\`#${r}\``).join(', ')})` : ''}`)
  sections.push(`- **Availability**: ${availability}`)
  sections.push(`- **Implementation Status**: \`${implementationStatus}\``)
  sections.push(`- **Frontend Entry File**: \`${tool.entryFile || 'unknown'}\``)
  sections.push(`- **Backend Module**: ${backendMod ? `\`${backendMod.info.id}\` (\`/api/v1/${backendMod.info.api_prefix || backendMod.info.id}\`)` : 'None (client-side only)'}`)
  if (tool.workspace) {
    sections.push(
      `- **Workspace**: ${tool.workspace.isHub ? `Hub for workspace \`${tool.workspace.id}\`` : `Member tab "${tool.workspace.viewLabel}" inside workspace \`${tool.workspace.id}\``} (views: ${tool.workspace.views.map((v) => `${v.label} [\`${v.toolId}\`]`).join(', ')})`,
    )
  }
  sections.push(`- **Search Keywords & Aliases**: ${[...(tool.aliases || []), ...(tool.keywords || [])].slice(0, 16).join(', ') || tool.name}`)
  sections.push('')

  sections.push(`## What It Does & Functionality`)
  sections.push(overlay?.purpose || tool.description)
  if (overlay?.problemSolved) {
    sections.push('', `**Problem Solved**: ${overlay.problemSolved}`)
  }
  if (overlay?.extraFunctionality?.length) {
    sections.push('', '### Key Capabilities', ...overlay.extraFunctionality.map((f) => `- ${f}`))
  }
  const capsLines = []
  if (ins.tabs.length) {
    capsLines.push(`- **Sub-Views / Tabs (${ins.tabs.length})**: ${ins.tabs.map((t) => `${t.label} (\`${t.id}\`)`).join(', ')}`)
  }
  if (ins.exportsAndFormats.length) {
    capsLines.push(`- **Supported Formats & Outputs**: ${ins.exportsAndFormats.join(', ')}`)
  }
  if (ins.supportedSites.length) {
    capsLines.push(`- **Supported Websites / Targets**: ${ins.supportedSites.join(', ')}`)
  }
  if (tool.capabilities.length) {
    capsLines.push(`- **Extension Capabilities**: ${tool.capabilities.map((c) => `\`${c}\``).join(', ')}`)
  }
  if (capsLines.length) {
    sections.push('', ...capsLines)
  }
  sections.push('')

  sections.push(`## Where to Find & How to Use (Step-by-Step User Guide)`)
  howToSteps.forEach((step, idx) => {
    sections.push(`${idx + 1}. ${step}`)
  })
  if (tool.searchEntries?.length) {
    sections.push(
      '',
      '### Deep-Link Command Palette Shortcuts',
      ...tool.searchEntries.slice(0, 12).map((se) => {
        const qp = se.params
          ? '?' +
            Object.entries(se.params)
              .map(([k, v]) => `${k}=${v}`)
              .join('&')
          : ''
        return `- **${se.fallbackLabel || se.id}** -> \`#${tool.route}${qp}\``
      }),
    )
  }
  sections.push('')

  sections.push(`## Frontend Implementation`)
  sections.push(`- **Files in Tool Directory (${ins.sourceFiles.length}, ~${ins.lineCount} LOC)**: ${ins.sourceFiles.slice(0, 15).map((f) => `\`${f}\``).join(', ')}${ins.sourceFiles.length > 15 ? ` (+${ins.sourceFiles.length - 15} more)` : ''}`)
  if (ins.headings.length) sections.push(`- **UI Sections / Headings**: ${ins.headings.join(', ')}`)
  if (ins.buttons.length) sections.push(`- **Primary Actions / Buttons**: ${ins.buttons.slice(0, 14).join(', ')}`)
  if (ins.inputs.length) sections.push(`- **Inputs / Form Controls**: ${ins.inputs.slice(0, 10).join(', ')}`)
  if (ins.modalsAndDrawers.length) sections.push(`- **Dialogs / Drawers**: ${ins.modalsAndDrawers.join(', ')}`)
  const uiStates = [
    ins.hasFiltersOrSearch ? 'search/filter' : null,
    ins.hasSorting ? 'sorting' : null,
    ins.hasTable ? 'table view' : null,
    ins.hasCharts ? 'Recharts visualizations' : null,
    ins.hasDragAndDrop ? 'drag-and-drop (@dnd-kit)' : null,
    ins.hasLoadingState ? 'loading state' : null,
    ins.hasEmptyState ? 'empty state' : null,
    ins.hasErrorState ? 'error state' : null,
  ].filter(Boolean)
  if (uiStates.length) sections.push(`- **UI Patterns Detected**: ${uiStates.join(', ')}`)
  if (ins.coreDependencies.length) {
    sections.push(`- **Core Dependencies**: ${ins.coreDependencies.slice(0, 12).map((c) => `\`${c}\``).join(', ')}`)
  }
  if (ins.featureDependencies.length) {
    sections.push(`- **Feature Dependencies**: ${ins.featureDependencies.slice(0, 8).map((c) => `\`${c}\``).join(', ')}`)
  }
  sections.push('')

  sections.push(`## Backend & Extension Messaging`)
  if (ins.messagesSent.length) {
    sections.push(`- **Extension Messages Dispatched**: ${ins.messagesSent.slice(0, 16).map((m) => `\`${m}\``).join(', ')}`)
  }
  if (ins.backgroundHandlers.length) {
    sections.push(`- **Background / Content Handlers**: ${ins.backgroundHandlers.map((h) => `\`${h}\``).join(', ')}`)
  }
  if (backendEndpoints.length) {
    sections.push(`- **Backend Endpoints (${backendEndpoints.length} in OpenAPI for \`${backendMod.info.id}\`)**:`)
    for (const ep of backendEndpoints.slice(0, 20)) {
      sections.push(`  - \`${ep.method} ${ep.path}\` (${ep.access}${ep.operationId ? `, op: \`${ep.operationId}\`` : ''})`)
    }
    if (backendEndpoints.length > 20) {
      sections.push(`  - See full reference in \`product/api_reference/${backendMod.info.id}_api.md\`.`)
    }
  } else if (ins.backendPaths.length) {
    sections.push(`- **Referenced Backend Paths**: ${ins.backendPaths.map((p) => `\`${p}\``).join(', ')}`)
  } else {
    sections.push('- Runs purely client-side inside the extension with no backend HTTP calls.')
  }
  sections.push('')

  sections.push(`## Data & Storage`)
  if (ins.storageKeys.length) {
    sections.push(`- **Local Extension Storage Keys**: ${ins.storageKeys.map((k) => `\`${k}\``).join(', ')}`)
  }
  if (backendTables.length) {
    sections.push(
      `- **Backend Database Tables (${backendTables.length})**: ${backendTables.map((t) => `\`${t.table_name}\``).join(', ')}`,
    )
  }
  if (!ins.storageKeys.length && !backendTables.length) {
    sections.push('- Stateless or uses in-memory/tool-local state via `chrome.storage.local` (`src/core/storage/storageService.ts`).')
  }
  sections.push('')

  sections.push(`## Permissions, Integrations & Limitations`)
  if (tool.permissions.length) {
    sections.push(`- **Optional Permissions**: ${tool.permissions.map((p) => `\`${p}\``).join(', ')}`)
  }
  if (tool.capabilities.includes('PAGE_ACCESS') || tool.capabilities.includes('CONTENT_SCRIPT')) {
    sections.push('- **Site Access**: Requires active tab origin permission (`optional_host_permissions: <all_urls>`); cannot operate on `chrome://` or browser extension store pages.')
  }
  if (overlay?.limitations?.length) {
    sections.push('', '### Known Limitations & Implementation Status', ...overlay.limitations.map((l) => `- ${l}`))
  } else if (!tool.requires?.backend) {
    sections.push('- Runs locally in the browser; data stays on-device unless explicitly exported.')
  }
  sections.push('')

  sections.push(`## Troubleshooting`)
  if (overlay?.troubleshooting?.length) {
    sections.push(...overlay.troubleshooting.map((t) => `- ${t}`))
  } else {
    if (tool.capabilities.includes('PAGE_ACCESS') || tool.capabilities.includes('CONTENT_SCRIPT')) {
      sections.push('- **Cannot inspect page**: Ensure the active tab is an `http://` or `https://` page, click **Grant access** in `SiteAccessBar`, and reload the page.')
    }
    if (tool.requires?.backend) {
      sections.push('- **Tool unavailable or 401/404**: Check Settings -> Backend connection, sign in, and verify the backend module is enabled.')
    }
    sections.push('- **Cannot find the tool**: Press `Ctrl+K` / `Cmd+K` to open Command Palette and search by tool name, alias, or navigate directly to `#' + tool.route + '`.')
  }
  sections.push('')

  sections.push(`## Related Tools & Documents`)
  if (relatedTools.size) {
    sections.push(
      `- **Related Tools**: ${[...relatedTools]
        .map((rid) => {
          const rt = toolsById.get(rid)
          return rt ? `${rt.name} (\`${rt.id}\`, \`#${rt.route}\`)` : `\`${rid}\``
        })
        .join(', ')}`,
    )
  }
  if (overlay?.relatedDocs?.length) {
    sections.push(`- **Related Knowledge Docs**: ${overlay.relatedDocs.map((rd) => `\`${rd}\``).join(', ')}`)
  } else {
    sections.push('- **Related Knowledge Docs**: `product/navigation.md`, `product/overview.md`')
  }

  return {
    relPath: `product/tools/${tool.slug}.md`,
    meta: {
      document_id: `tool_${tool.slug}`,
      document_type: 'tool_documentation',
      module: backendMod?.info.id || tool.category,
      tool: tool.id,
      tool_name: tool.name,
      category: tool.category,
      subcategory: tool.toolkitGroup,
      route: tool.route,
      implementation_status: implementationStatus,
      source_type: 'codebase_analysis',
      source_files: sourceFiles,
      last_analyzed_version: d.appVersion,
      last_updated: d.generatedAt,
    },
    body: sections.join('\n') + '\n',
  }
}

function buildApiDocs(d) {
  const docs = []
  for (const mod of d.backend.modules) {
    const eps = d.openapi.endpoints.filter(
      (ep) =>
        ep.tags.includes(mod.info.id) ||
        (mod.info.api_prefix && ep.path.startsWith(`/api/v1/${mod.info.api_prefix}`)),
    )
    if (eps.length === 0) continue

    const lines = [
      `# Backend API Reference — ${mod.info.name} (\`${mod.info.id}\`)`,
      '',
      `## Module Overview`,
      `- **Module ID**: \`${mod.info.id}\``,
      `- **Description**: ${mod.info.description}`,
      `- **API Prefix**: \`/api/v1/${mod.info.api_prefix || mod.info.id}\``,
      `- **Requires**: ${mod.info.requires?.length ? mod.info.requires.map((r) => `\`${r}\``).join(', ') : 'None (core)'}`,
      `- **Optional Dependencies**: ${mod.info.optional?.length ? mod.info.optional.map((r) => `\`${r}\``).join(', ') : 'None'}`,
      `- **Capabilities**: ${mod.capabilities.length ? mod.capabilities.map((c) => `\`${c}\``).join(', ') : 'None'}`,
      `- **Feature Flags**: ${mod.feature_flags.length ? mod.feature_flags.map((f) => `\`${f.key}\` (${f.description})`).join('; ') : 'None'}`,
      `- **Database Tables**: ${mod.tables.length ? mod.tables.map((t) => `\`${t}\``).join(', ') : 'None'}`,
      '',
      `## HTTP Endpoints (${eps.length})`,
    ]

    for (const ep of eps) {
      lines.push(
        `- **\`${ep.method} ${ep.path}\`**`,
        `  - Operation ID: \`${ep.operationId || 'n/a'}\` | Access: \`${ep.access}\` | Response: \`${ep.responseStatus} ${ep.responseContentType}\`${ep.responseSchema ? ` (\`${ep.responseSchema}\`)` : ''}`,
      )
      if (ep.requestSchema) {
        lines.push(
          `  - Request Body: \`${ep.requestSchema}\`${ep.requestFields.length ? ` (fields: ${ep.requestFields.map((f) => `\`${f}\``).join(', ')})` : ''}`,
        )
      }
    }

    if (mod.scheduled_tasks.length) {
      lines.push('', '## Scheduled Background Tasks')
      for (const t of mod.scheduled_tasks) {
        lines.push(
          `- **\`${t.name}\`** (schedule: \`${t.schedule || 'on-demand'}\`, status: ${t.is_stub ? '`stub`' : '`implemented`'})`,
        )
      }
    }

    docs.push({
      relPath: `product/api_reference/${mod.info.id}_api.md`,
      meta: {
        document_id: `api_${mod.info.id}`,
        document_type: 'api_reference',
        module: mod.info.id,
        tool: mod.info.id === 'job_assistant' ? 'career.job-assistant' : mod.info.id === 'chat' ? 'ai.assistant' : mod.info.id === 'admin' ? 'admin.console' : 'backend',
        category: 'backend_api',
        subcategory: mod.info.id,
        route: `/api/v1/${mod.info.api_prefix || mod.info.id}`,
        implementation_status: ['email', 'export', 'files'].includes(mod.info.id) ? 'partial_stub' : 'implemented',
        source_type: 'codebase_analysis',
        source_files: [mod.plugin_file, ...mod.inbound_files, ...mod.service_files, 'src/generated/backend/openapi.json'],
        last_analyzed_version: d.appVersion,
        last_updated: d.generatedAt,
      },
      body: lines.join('\n') + '\n',
    })
  }
  return docs
}

function renderTableBlock(t) {
  const lines = [
    `### \`${t.table_name}\` (\`${t.class_name}\` — owner: \`${t.owner}\`)`,
    `- **Source**: \`${t.source_file}\``,
  ]
  if (t.inherited_columns.length) {
    lines.push(`- **Inherited Columns**: ${t.inherited_columns.join(', ')}`)
  }
  if (t.columns.length) {
    lines.push('- **Columns**:')
    for (const c of t.columns) {
      const attrs = [
        c.primary_key ? 'PK' : null,
        c.nullable ? 'nullable' : 'NOT NULL',
        c.index ? 'indexed' : null,
        c.unique ? 'unique' : null,
        c.foreign_keys.length ? `FK -> ${c.foreign_keys.join(', ')}` : null,
      ].filter(Boolean)
      lines.push(`  - \`${c.name}\`: \`${c.sql_type}\` (${attrs.join(', ')})`)
    }
  }
  if (t.unique_constraints.length) {
    lines.push(`- **Unique Constraints**: ${t.unique_constraints.map((u) => `\`${u}\``).join(', ')}`)
  }
  if (t.indexes.length) {
    lines.push(`- **Indexes**: ${t.indexes.map((ix) => `\`${ix}\``).join(', ')}`)
  }
  lines.push('')
  return lines.join('\n')
}

function buildDatabaseDocs(d) {
  const docs = []
  const byOwner = new Map()
  for (const t of d.backend.tables) {
    if (!byOwner.has(t.owner)) byOwner.set(t.owner, [])
    byOwner.get(t.owner).push(t)
  }

  const overviewLines = [
    '# Backend Database Schema Overview',
    '',
    `Browser Tool Box uses SQLAlchemy 2 Async with Alembic multi-branch migrations supporting **SQLite** (local dev under \`server/var/\`) and **MySQL 8** (production). All primary keys use UUIDv7 stored as \`CHAR(36)\`.`,
    '',
    `## Summary (${d.backend.tables.length} Tables across ${byOwner.size} Owners)`,
    '',
    ...[...byOwner.entries()].map(
      ([owner, tables]) => `- **\`${owner}\`** (${tables.length}): ${tables.map((t) => `\`${t.table_name}\``).join(', ')}`,
    ),
    '',
    '## Non-Job-Assistant Tables',
    '',
  ]

  for (const [owner, tables] of byOwner.entries()) {
    if (owner === 'job_assistant') continue
    overviewLines.push(`## Module: \`${owner}\``, '')
    for (const t of tables) overviewLines.push(renderTableBlock(t))
  }

  overviewLines.push('## Alembic Migrations', '')
  for (const mig of d.backend.migrations) {
    overviewLines.push(
      `- \`${mig.revision}\` (branch: \`${JSON.stringify(mig.branch_labels)}\`): ${mig.summary} — \`${mig.file}\``,
    )
  }

  docs.push({
    relPath: 'product/database/schema_overview.md',
    meta: {
      document_id: 'database_schema_overview',
      document_type: 'database_schema',
      module: 'database',
      tool: 'backend',
      category: 'database',
      subcategory: 'schema',
      route: '/api/v1/meta/health',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [...new Set(d.backend.tables.map((t) => t.source_file))],
      last_analyzed_version: d.appVersion,
      last_updated: d.generatedAt,
    },
    body: overviewLines.join('\n') + '\n',
  })

  const jaTables = byOwner.get('job_assistant') || []
  const jaLines = [
    '# Job Assistant Database Schema (`ja_*` Tables)',
    '',
    `The \`job_assistant\` module owns **${jaTables.length} tables** storing user profiles, resumes, answer banks, companies, jobs, applications, status event history, contacts, interviews, reminders, capture candidates, form snapshots, generated documents, and daily stats rollups. All user records are isolated by \`user_id\` (FK -> \`users.id\`, \`ON DELETE CASCADE\`) and use soft delete (\`deleted_at\`) on \`JaEntity\` models.`,
    '',
    '## Personal Data Separation Rule',
    '',
    '- Product documentation is stored in `rag_product_chunks` (no `user_id`) and HNSW namespace `rag_product`.',
    '- Live personal Job Assistant queries in the AI Assistant (`ja.applications_summary`, `ja.search_applications`, `ja.interviews_overview`, `ja.skills_analytics`, `ja.reminders_and_followups`) read directly from these SQL tables scoped to the authenticated `user_id` rather than relying on stale embeddings.',
    '',
    ...jaTables.map(renderTableBlock),
  ]

  docs.push({
    relPath: 'product/database/job_assistant_schema.md',
    meta: {
      document_id: 'database_job_assistant_schema',
      document_type: 'database_schema',
      module: 'job_assistant',
      tool: 'career.job-assistant',
      category: 'career',
      subcategory: 'database',
      route: '/career/job-assistant',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: ['server/app/modules/job_assistant/adapters/outbound/models.py'],
      last_analyzed_version: d.appVersion,
      last_updated: d.generatedAt,
    },
    body: jaLines.join('\n') + '\n',
  })

  return docs
}

function buildConfigDoc(d) {
  const lines = [
    '# Configuration, Environment Variables & Feature Flags',
    '',
    '## Configuration Precedence (Later Wins)',
    '',
    '1. Pydantic model defaults (`server/app/core/config/` and module `*Settings` classes)',
    '2. `server/config/settings.yaml` (base defaults — optional modules dormant by default)',
    '3. `server/config/settings.<BT_ENV>.yaml` (`development`, `test`, `production`)',
    '4. `server/.env` (development only, `BT__*` keys — secret values are never committed or documented)',
    '5. Process environment variables (`BT__SECTION__KEY`)',
    '',
    '## Module Settings Schemas',
    '',
  ]

  for (const mod of d.backend.modules) {
    if (!mod.settings_fields.length) continue
    lines.push(`### Module \`${mod.info.id}\``)
    for (const f of mod.settings_fields) {
      lines.push(
        `- **\`modules.${mod.info.id}.${f.name}\`** (\`${f.type}\`, default: \`${JSON.stringify(f.default)}\`): ${f.description || 'Configuration setting'}`,
      )
    }
    lines.push('')
  }

  lines.push('## Feature Flags by Module', '')
  for (const mod of d.backend.modules) {
    if (!mod.feature_flags.length) continue
    lines.push(`### \`${mod.info.id}\``)
    for (const fl of mod.feature_flags) {
      lines.push(
        `- **\`${mod.info.id}.${fl.key}\`** (default: \`${fl.default ?? 'module-defined'}\`, public: \`${fl.public}\`): ${fl.description}`,
      )
    }
    lines.push('')
  }

  lines.push('## Development Module Defaults (`server/config/settings.development.yaml`)', '')
  const devMods = d.backend.configs.yaml_files?.['settings.development.yaml']?.modules || {}
  for (const [k, v] of Object.entries(devMods)) {
    lines.push(`- **\`modules.${k}\`**: \`${JSON.stringify(v)}\``)
  }
  lines.push('')

  lines.push('## Environment Variable Names (`server/.env.example` — Names Only, Zero Secret Values)', '')
  for (const ev of d.backend.configs.env_vars || []) {
    lines.push(`- \`${ev.name}\``)
  }

  return {
    relPath: 'product/configuration/settings_and_flags.md',
    meta: {
      document_id: 'config_settings_and_flags',
      document_type: 'configuration',
      module: 'config',
      tool: 'backend',
      category: 'configuration',
      subcategory: 'settings',
      route: '/admin',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: [
        'server/config/settings.yaml',
        'server/config/settings.development.yaml',
        'server/config/settings.production.yaml',
        'server/.env.example',
        'docs/backend/CONFIG.md',
      ],
      last_analyzed_version: d.appVersion,
      last_updated: d.generatedAt,
    },
    body: lines.join('\n') + '\n',
  }
}

function buildCoverageReport(d, generatedDocs) {
  const cov = d.coverage
  const lines = [
    '# Browser Tool Box — Codebase Discovery & Coverage Report',
    '',
    `- **Generated At**: \`${d.generatedAt}\``,
    `- **Application Version**: \`${d.appVersion}\``,
    `- **Generated RAG Documents**: ${generatedDocs.length}`,
    '',
    '## Discovered Totals',
    '',
    `- **Frontend Source Files Scanned**: ${cov.frontendSourceFilesCount} (\`src/**\`)`,
    `- **Frontend Registered Tools Discovered**: ${cov.registeredToolsCount} (matched against ${cov.frontendToolEntryFilesCount} \`src/tools/**/Tool.tsx\` files)`,
    `- **Home Workbench Sections**: ${d.sections.length} + \`career\` home section`,
    `- **Tool Categories**: ${d.categories.length}`,
    `- **Multi-Tool Workspaces**: ${d.workspaces.length}`,
    `- **Extension Background Subsystems**: ${d.messaging.backgroundHooks.length}`,
    `- **Extension Message Types**: ${d.messaging.messageTypeCount}`,
    `- **Backend Python Files Inspected**: ${cov.serverAppFilesCount} (\`server/app/**\`) + ${cov.serverTestFilesCount} test files`,
    `- **Backend Modules Discovered**: ${cov.backendModulesCount}`,
    `- **Backend OpenAPI Endpoints Discovered**: ${cov.openapiEndpointsCount}`,
    `- **Database Tables Discovered**: ${cov.databaseTablesCount}`,
    '',
    '## Explicitly Excluded Files & Directories',
    '',
    ...cov.excludedTrees.map(
      (ex) => `- **\`${ex.path}\`** (${ex.fileCount ? `${ex.fileCount} files` : 'excluded tree'}): ${ex.reason}`,
    ),
    '',
    '## Unregistered / Legacy Tool Entry Files Found',
    '',
    ...(cov.unregisteredToolFiles.length
      ? cov.unregisteredToolFiles.map(
          (f) =>
            `- \`${f}\` — present on disk as a legacy component; \`developer.timestamp-toolkit\` currently loads \`src/tools/datetime/datetime-toolkit/Tool.tsx\` and \`LEGACY_TOOL_ROUTES\` redirects \`/tools/developer/timestamp-toolkit\` to \`datetime.toolkit\`.`,
        )
      : ['- None (100% of Tool.tsx files matched).']),
    '',
    '## Verified Implemented vs Stubbed Matrix (Job Assistant & Backend Integrations)',
    '',
    '- **Implemented End-to-End**: All 96 local browser tools, Job Assistant Kanban/List/Quick Add/Transition/Undo, Dashboard live SQL KPIs, Job Intelligence pipeline (`POST /api/v1/ja/detect`, `/ja/application-events`, `/ja/scrape`, `/ja/analyze`, `/ja/detection-settings`, `/ja/review-queue`, `/ja/analytics`), Client-side Job Portal Detector & confidence scoring, Ollama chat & embeddings (`AiBackedEmbedder`), Hybrid HNSW+BM25 Product RAG, Live personal Job Assistant Chat Tools, Admin Console, Auth & AES-GCM refresh token flow.',
    '- **Stubbed / Partial (Explicitly Documented as Limitations)**:',
    '  - Email transport uses `ImapStubProvider` and Gmail OAuth (`POST /api/v1/email/gmail/auth-url`) is not registered yet (though pure-domain `email/domain/classifier.py` and `matcher.py` + `em_messages` schema are present).',
    '  - `GET /api/v1/export/applications.xlsx` is not registered yet (only stub `POST /api/v1/export/jobs.csv` exists).',
    '  - Discovery feeds (`remotive`, `greenhouse_rss`, `lever_feed`) return synthetic stub listings while DB persistence/dedupe works.',
    '  - Scheduled tasks `job_assistant.reminders.due` and `job_assistant.applications.auto_ghost` currently only log `status="checked"` (while `job.enrich`, `ai.retry_pending`, and `dashboard.rollup` execute real logic).',
    '  - `AtsKeywordsPanel.tsx` and `capture/extractors/generic.ts` exist on disk but are not yet mounted in `JobAssistantTool`.',
    '  - `ProfilePanel` is read-only (`GET /api/v1/ja/profile/autofill-memory`); `ResumePanel` stores text summaries without binary file upload.',
    '',
    '## Discovered Tool Catalog (All ' + d.tools.length + ' Tools)',
    '',
    ...d.tools.map(
      (t) =>
        `- **${t.name}** (\`${t.id}\`) — route \`#${t.route}\` | category \`${t.category}\` | section \`${t.sectionId || t.homeSection || 'all'}\` -> \`product/tools/${t.slug}.md\``,
    ),
    '',
    '## Unresolved Implementation Questions',
    '',
    '- When will `detectorCoordinator.ts` endpoints (`/api/v1/ja/application-events`, `/api/v1/ja/detect`, `/api/v1/ja/detection-settings`) be wired to `domain/confidence.py` and `domain/dedupe.py` on the FastAPI server?',
    '- Should `src/tools/developer/timestamp-toolkit/Tool.tsx` be removed now that `developer.timestamp-toolkit` loads `datetime-toolkit`?',
    '- Should `AtsKeywordsPanel.tsx` be mounted as a tab or drawer inside `JobAssistantTool` once context-menu SSE wiring is added?',
  ]

  return {
    relPath: 'coverage_report.md',
    meta: {
      document_id: 'codebase_coverage_report',
      document_type: 'coverage_report',
      module: 'platform',
      tool: 'browser_toolbox',
      category: 'platform',
      subcategory: 'coverage',
      route: '/',
      implementation_status: 'implemented',
      source_type: 'codebase_analysis',
      source_files: ['scripts/rag/discover.mjs', 'scripts/rag/inspect_server.py', 'scripts/rag/generate-knowledge.mjs'],
      last_analyzed_version: d.appVersion,
      last_updated: d.generatedAt,
    },
    body: lines.join('\n') + '\n',
  }
}

function listExistingMarkdown(rootDir, base = rootDir, out = []) {
  if (!existsSync(base)) return out
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    const full = join(base, entry.name)
    if (entry.isDirectory()) listExistingMarkdown(rootDir, full, out)
    else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full.slice(rootDir.length + 1).split('\\').join('/'))
    }
  }
  return out
}

export function generateKnowledge(outDir = join(REPO_ROOT, 'rag_knowledge')) {
  const discovered = discoverCodebase()
  const toolsById = new Map(discovered.tools.map((t) => [t.id, t]))

  const docs = [
    ...buildPlatformDocuments(discovered),
    ...discovered.tools.map((tool) => buildToolDoc(tool, discovered, toolsById)),
    ...buildApiDocs(discovered),
    ...buildDatabaseDocs(discovered),
    buildConfigDoc(discovered),
  ]

  const coverageDoc = buildCoverageReport(discovered, docs)
  docs.push(coverageDoc)

  mkdirSync(outDir, { recursive: true })
  const writtenRelPaths = new Set()
  const manifestEntries = []

  for (const doc of docs) {
    const fullText = renderFrontmatter(doc.meta) + doc.body
    const absTarget = join(outDir, doc.relPath)
    mkdirSync(dirname(absTarget), { recursive: true })
    writeFileSync(absTarget, fullText, 'utf8')
    writtenRelPaths.add(doc.relPath)
    manifestEntries.push({
      document_id: doc.meta.document_id,
      document_type: doc.meta.document_type,
      path: doc.relPath,
      module: doc.meta.module,
      tool: doc.meta.tool,
      category: doc.meta.category,
      route: doc.meta.route || null,
      content_hash: sha256(fullText),
      bytes: Buffer.byteLength(fullText, 'utf8'),
    })
  }

  // Prune stale .md files from previous runs
  const existing = listExistingMarkdown(outDir)
  let removed = 0
  for (const relPath of existing) {
    if (!writtenRelPaths.has(relPath)) {
      rmSync(join(outDir, relPath), { force: true })
      removed += 1
    }
  }

  manifestEntries.sort((a, b) => a.path.localeCompare(b.path))
  const manifest = {
    generated_at: discovered.generatedAt,
    app_version: discovered.appVersion,
    document_count: manifestEntries.length,
    tools_count: discovered.tools.length,
    backend_modules_count: discovered.backend.modules.length,
    endpoints_count: discovered.openapi.endpointCount,
    tables_count: discovered.backend.tables.length,
    documents: manifestEntries,
  }
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')

  return {
    outDir,
    written: docs.length,
    removed,
    toolsCount: discovered.tools.length,
    backendModulesCount: discovered.backend.modules.length,
    endpointsCount: discovered.openapi.endpointCount,
    tablesCount: discovered.backend.tables.length,
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      out: { type: 'string', default: join(REPO_ROOT, 'rag_knowledge') },
    },
  })
  const outDir = resolve(REPO_ROOT, values.out)
  const summary = generateKnowledge(outDir)
  console.log(
    `Generated ${summary.written} RAG knowledge documents (${summary.toolsCount} tools, ${summary.backendModulesCount} backend modules, ${summary.endpointsCount} API endpoints, ${summary.tablesCount} DB tables; removed ${summary.removed} stale files) -> ${summary.outDir}`,
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
