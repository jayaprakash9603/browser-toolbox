#!/usr/bin/env node
/**
 * Automatic codebase discovery engine for Browser Tool Box (One Panel).
 *
 * Inspects:
 *  - Frontend tool registries (`src/modules/*\/registry.ts`), feature contributions
 *    (`src/tools/**\/contribution.ts`, `src/features/*\/contribution.ts`), sections,
 *    categories, workspaces, legacy routes, search entries, and i18n strings.
 *  - Every tool's actual `.ts`/`.tsx` source tree via the TypeScript compiler AST.
 *  - Extension manifest, commands, background registrations, messaging protocol, and handlers.
 *  - OpenAPI spec (`src/generated/backend/openapi.json`) and Python FastAPI backend
 *    modules/models/configs via `scripts/rag/inspect_server.py`.
 *
 * Explicitly excludes frozen vendored trees (`vendor/mobile-simulator/**`, `public/frames/**`)
 * and runtime secrets (`server/.env`).
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = resolve(__dirname, '../..')

function toPosix(p) {
  return p.split('\\').join('/')
}

function rel(absPath) {
  return toPosix(relative(REPO_ROOT, absPath))
}

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '.git' ||
        entry.name === '__pycache__' ||
        entry.name === '.venv'
      ) {
        continue
      }
      walkFiles(full, predicate, out)
    } else if (entry.isFile() && predicate(full)) {
      out.push(full)
    }
  }
  return out
}

function parseTs(absPath) {
  const text = readFileSync(absPath, 'utf8')
  const kind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  return ts.createSourceFile(absPath, text, ts.ScriptTarget.Latest, true, kind)
}

function propName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)) {
    return node.text
  }
  return null
}

function evalNode(node, sf) {
  if (!node) return undefined
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text
  if (ts.isNumericLiteral(node)) return Number(node.text)
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false
  if (node.kind === ts.SyntaxKind.NullKeyword) return null
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
    const v = evalNode(node.operand, sf)
    return typeof v === 'number' ? -v : undefined
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) {
    return evalNode(node.expression, sf)
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.map((el) => evalNode(el, sf)).filter((v) => v !== undefined)
  }
  if (ts.isObjectLiteralExpression(node)) {
    const obj = {}
    for (const p of node.properties) {
      if (ts.isPropertyAssignment(p)) {
        const k = propName(p.name)
        if (!k) continue
        if (k === 'loader' || k === 'icon') {
          obj[k] = p.initializer.getText(sf)
        } else {
          const v = evalNode(p.initializer, sf)
          if (v !== undefined) obj[k] = v
        }
      } else if (ts.isShorthandPropertyAssignment(p)) {
        obj[p.name.text] = p.name.text
      }
    }
    return obj
  }
  if (ts.isConditionalExpression(node)) {
    return evalNode(node.whenTrue, sf)
  }
  if (ts.isTemplateExpression(node)) {
    return node.getText(sf).slice(1, -1)
  }
  return undefined
}

function extractLoaderPath(loaderText) {
  if (typeof loaderText !== 'string') return null
  const m = loaderText.match(/import\(\s*['"]([^'"]+)['"]\s*\)/)
  if (!m) return null
  const spec = m[1]
  if (spec.startsWith('@/')) {
    const base = join(REPO_ROOT, 'src', spec.slice(2))
    for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
      if (existsSync(base + ext)) return rel(base + ext)
    }
    return `src/${spec.slice(2)}.tsx`
  }
  return spec
}

function extractDefineTools(absPath) {
  const sf = parseTs(absPath)
  const tools = []
  let featureMeta = null

  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fnName = node.expression.text
      if (fnName === 'defineTool' && node.arguments.length >= 1 && ts.isObjectLiteralExpression(node.arguments[0])) {
        const obj = evalNode(node.arguments[0], sf)
        if (obj && obj.id) {
          tools.push({
            ...obj,
            registryFile: rel(absPath),
            entryFile: extractLoaderPath(obj.loader),
          })
        }
      } else if (
        fnName === 'defineFeature' &&
        node.arguments.length >= 1 &&
        ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        const raw = node.arguments[0]
        const obj = evalNode(raw, sf) || {}
        // Check for `.map((tool) => ({ ...tool, requires: ... }))` style tools override (e.g. ai/assistant/contribution.ts)
        let extraRequires = null
        let importsAiRegistry = false
        const srcText = sf.getText()
        if (srcText.includes('@/modules/ai/registry')) importsAiRegistry = true
        const flagMatch = srcText.match(/featureFlag:\s*['"]([^'"]+)['"]/)
        if (flagMatch) extraRequires = { featureFlag: flagMatch[1] }
        featureMeta = {
          id: obj.id,
          version: obj.version || '1',
          requires: obj.requires || null,
          features: Array.isArray(obj.features) ? obj.features : [],
          contributionFile: rel(absPath),
          extraRequires,
          importsAiRegistry,
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
  return { tools, featureMeta }
}

function discoverSections() {
  const absPath = join(REPO_ROOT, 'src/core/registry/sections.ts')
  const sf = parseTs(absPath)
  let sections = []
  let categoryToSection = {}
  let homeSectionIds = []

  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      if (node.name.text === 'SECTIONS') {
        sections = evalNode(node.initializer, sf) || []
      } else if (node.name.text === 'CATEGORY_TO_SECTION') {
        categoryToSection = evalNode(node.initializer, sf) || {}
      } else if (node.name.text === 'HOME_SECTION_IDS') {
        homeSectionIds = evalNode(node.initializer, sf) || []
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return { sections, categoryToSection, homeSectionIds }
}

function discoverCategories() {
  const absPath = join(REPO_ROOT, 'src/core/registry/categories.ts')
  const sf = parseTs(absPath)
  let categories = []
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'CATEGORIES') {
      categories = evalNode(node.initializer, sf) || []
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return categories
}

function discoverWorkspaces() {
  const absPath = join(REPO_ROOT, 'src/core/registry/workspaces.ts')
  const sf = parseTs(absPath)
  let workspaces = []
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'WORKSPACES') {
      workspaces = evalNode(node.initializer, sf) || []
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return workspaces
}

function discoverLegacyRoutes() {
  const absPath = join(REPO_ROOT, 'src/app/legacyToolRoutes.ts')
  const sf = parseTs(absPath)
  let legacy = {}
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'LEGACY_TOOL_ROUTES') {
      legacy = evalNode(node.initializer, sf) || {}
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return legacy
}

function discoverSearchEntries() {
  const absPath = join(REPO_ROOT, 'src/features/search/allToolSearchEntries.ts')
  const sf = parseTs(absPath)
  const map = {}

  function parseEntry(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fn = node.expression.text
      const args = node.arguments.map((a) => evalNode(a, sf))
      if (fn === 'tab') {
        return {
          id: args[0],
          labelKey: args[1],
          fallbackLabel: args[2],
          params: { tab: args[3], ...(typeof args[4] === 'object' ? args[4] : {}) },
        }
      }
      if (fn === 'focus') {
        return {
          id: args[0],
          labelKey: args[1],
          fallbackLabel: args[2],
          keywords: Array.isArray(args[4]) ? args[4] : [],
          params: { focus: args[3] },
        }
      }
    }
    if (ts.isObjectLiteralExpression(node)) {
      return evalNode(node, sf)
    }
    return null
  }

  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'TOOL_SEARCH_ENTRIES' &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      for (const prop of node.initializer.properties) {
        if (ts.isPropertyAssignment(prop)) {
          const toolId = propName(prop.name)
          if (!toolId) continue
          const entries = []
          if (ts.isArrayLiteralExpression(prop.initializer)) {
            for (const el of prop.initializer.elements) {
              const parsed = parseEntry(el)
              if (parsed) entries.push(parsed)
            }
          }
          map[toolId] = entries
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return map
}

function discoverToolI18nOverrides() {
  const absPath = join(REPO_ROOT, 'src/i18n/locales/toolRegistryEn.ts')
  if (!existsSync(absPath)) return {}
  const sf = parseTs(absPath)
  let strings = {}
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'toolRegistryStrings') {
      strings = evalNode(node.initializer, sf) || {}
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return strings
}

function discoverChromeMessages() {
  const absPath = join(REPO_ROOT, 'public/_locales/en/messages.json')
  if (!existsSync(absPath)) return {}
  return JSON.parse(readFileSync(absPath, 'utf8'))
}

function discoverManifest() {
  const absPath = join(REPO_ROOT, 'manifest.config.ts')
  const sf = parseTs(absPath)
  const out = {
    chromiumPermissions: [],
    firefoxPermissions: [],
    optionalPermissions: [],
    firefoxOptionalPermissions: [],
    contentScripts: [],
    dnrRulesets: [],
    webAccessibleResources: [],
    commands: [],
  }

  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const name = node.name.text
      if (name === 'chromiumPermissions') out.chromiumPermissions = evalNode(node.initializer, sf) || []
      if (name === 'firefoxPermissions') out.firefoxPermissions = evalNode(node.initializer, sf) || []
      if (name === 'optionalPermissions') out.optionalPermissions = evalNode(node.initializer, sf) || []
      if (name === 'firefoxOptionalPermissions') out.firefoxOptionalPermissions = evalNode(node.initializer, sf) || []
    }
    if (ts.isPropertyAssignment(node)) {
      const k = propName(node.name)
      if (k === 'content_scripts') out.contentScripts = evalNode(node.initializer, sf) || []
      if (k === 'rule_resources') out.dnrRulesets = evalNode(node.initializer, sf) || []
      if (k === 'web_accessible_resources') out.webAccessibleResources = evalNode(node.initializer, sf) || []
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)

  const cmdPath = join(REPO_ROOT, 'src/core/commands/manifest.ts')
  if (existsSync(cmdPath)) {
    const csf = parseTs(cmdPath)
    let ids = []
    let descs = {}
    let keys = {}
    function visitCmd(n) {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
        if (n.name.text === 'MANIFEST_COMMAND_IDS') ids = evalNode(n.initializer, csf) || []
        if (n.name.text === 'DESCRIPTIONS') descs = evalNode(n.initializer, csf) || {}
        if (n.name.text === 'SUGGESTED_KEYS') keys = evalNode(n.initializer, csf) || {}
      }
      ts.forEachChild(n, visitCmd)
    }
    visitCmd(csf)
    const messages = discoverChromeMessages()
    out.commands = ids.map((id) => {
      const rawDesc = descs[id] || ''
      const msgKey = rawDesc.replace(/^__MSG_/, '').replace(/__$/, '')
      return {
        id,
        description: messages[msgKey]?.message || rawDesc,
        suggestedKey: keys[id] || null,
      }
    })
  }

  return out
}

function discoverBackgroundAndMessaging() {
  const bgIndex = join(REPO_ROOT, 'src/chrome/background/index.ts')
  const bgHooks = []
  if (existsSync(bgIndex)) {
    const sf = parseTs(bgIndex)
    function visit(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'safeRegister' &&
        node.arguments.length >= 1
      ) {
        const label = evalNode(node.arguments[0], sf)
        if (typeof label === 'string') bgHooks.push(label)
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }

  const msgTypesPath = join(REPO_ROOT, 'src/core/messaging/types.ts')
  const messageTypes = []
  if (existsSync(msgTypesPath)) {
    const src = readFileSync(msgTypesPath, 'utf8')
    const re = /\btype:\s*'([A-Z0-9_]+)'/g
    const seen = new Set()
    let m
    while ((m = re.exec(src))) {
      if (!seen.has(m[1])) {
        seen.add(m[1])
        messageTypes.push(m[1])
      }
    }
  }

  const handlersByType = {}
  const srcFiles = walkFiles(join(REPO_ROOT, 'src'), (f) => f.endsWith('.ts') || f.endsWith('.tsx'))
  for (const abs of srcFiles) {
    const src = readFileSync(abs, 'utf8')
    if (!src.includes('registerMessageHandler')) continue
    const re = /registerMessageHandler\(\s*'([A-Z0-9_]+)'/g
    let m
    while ((m = re.exec(src))) {
      const t = m[1]
      if (!handlersByType[t]) handlersByType[t] = []
      const r = rel(abs)
      if (!handlersByType[t].includes(r)) handlersByType[t].push(r)
    }
  }

  return {
    backgroundHooks: bgHooks,
    messageTypeCount: messageTypes.length,
    messageTypes,
    handlersByType,
  }
}

function cleanText(raw) {
  return raw.replace(/\s+/g, ' ').trim()
}

function jsxChildrenText(node) {
  const parts = []
  if (!node.children) return ''
  for (const child of node.children) {
    if (ts.isJsxText(child)) {
      const t = cleanText(child.getText())
      if (t) parts.push(t)
    } else if (ts.isJsxExpression(child) && child.expression) {
      if (ts.isStringLiteral(child.expression)) {
        parts.push(child.expression.text)
      } else if (
        ts.isCallExpression(child.expression) &&
        ts.isIdentifier(child.expression.expression) &&
        child.expression.expression.text === 't' &&
        child.expression.arguments.length >= 2 &&
        ts.isStringLiteral(child.expression.arguments[1])
      ) {
        parts.push(child.expression.arguments[1].text)
      }
    }
  }
  return cleanText(parts.join(' '))
}

function getJsxAttr(opening, attrName, sf) {
  for (const attr of opening.attributes.properties) {
    if (ts.isJsxAttribute(attr) && attr.name.text === attrName && attr.initializer) {
      if (ts.isStringLiteral(attr.initializer)) return attr.initializer.text
      if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
        return evalNode(attr.initializer.expression, sf)
      }
    }
  }
  return undefined
}

function inspectToolSourceTree(tool, handlersByType) {
  const result = {
    sourceFiles: [],
    tabs: [],
    buttons: [],
    headings: [],
    inputs: [],
    modalsAndDrawers: [],
    exportsAndFormats: [],
    supportedSites: [],
    messagesSent: [],
    backgroundHandlers: [],
    backendPaths: [],
    storageKeys: [],
    coreDependencies: [],
    featureDependencies: [],
    hasLoadingState: false,
    hasEmptyState: false,
    hasErrorState: false,
    hasFiltersOrSearch: false,
    hasSorting: false,
    hasTable: false,
    hasCharts: false,
    hasDragAndDrop: false,
    lineCount: 0,
  }

  if (!tool.entryFile) return result
  const absEntry = join(REPO_ROOT, tool.entryFile)
  if (!existsSync(absEntry)) return result
  const toolDir = dirname(absEntry)
  const files = walkFiles(toolDir, (f) => f.endsWith('.ts') || f.endsWith('.tsx'))
  result.sourceFiles = files.map(rel).sort()

  const tabsMap = new Map()
  const buttons = new Set()
  const headings = new Set()
  const inputs = new Set()
  const modals = new Set()
  const formats = new Set()
  const sites = new Set()
  const messages = new Set()
  const apiPaths = new Set()
  const storageKeys = new Set()
  const coreDeps = new Set()
  const featDeps = new Set()

  for (const abs of files) {
    const raw = readFileSync(abs, 'utf8')
    result.lineCount += raw.split('\n').length
    const sf = parseTs(abs)

    // Detect patterns across the tool source
    if (/Skeleton|isLoading|Loading|Spinner|Loader2/.test(raw)) result.hasLoadingState = true
    if (/EmptyState|No .* found|Nothing|empty/i.test(raw)) result.hasEmptyState = true
    if (/isError|Alert|destructive|errorMessage|catch\s*\(/.test(raw)) result.hasErrorState = true
    if (/filter|searchQuery|SearchIcon|search\b/i.test(raw)) result.hasFiltersOrSearch = true
    if (/sortBy|sortOrder|sortDir|ArrowUpDown|\.sort\(/.test(raw)) result.hasSorting = true
    if (/<Table|<table\b/.test(raw)) result.hasTable = true
    if (/recharts|ResponsiveContainer|BarChart|LineChart|PieChart|AreaChart/.test(raw)) result.hasCharts = true
    if (/@dnd-kit|DndContext|useSortable/.test(raw)) result.hasDragAndDrop = true

    // Export / file formats
    const formatMatchers = [
      ['JSON', /\bjson\b|application\/json|\.json/i],
      ['CSV', /\bcsv\b|text\/csv|\.csv/i],
      ['Excel (XLSX)', /\bxlsx\b|spreadsheet|\.xlsx/i],
      ['XML', /\bxml\b|\.xml/i],
      ['YAML', /\byaml\b|\.ya?ml/i],
      ['SQL', /\bsql\b|\.sql/i],
      ['Markdown', /\bmarkdown\b|\.md\b/i],
      ['HTML', /\bhtml\b|\.html\b/i],
      ['CSS', /\bcss\b|\.css\b/i],
      ['PDF', /\bpdf\b|pdf-lib|jspdf|pdfjs/i],
      ['SVG', /\bsvg\b|\.svg/i],
      ['PNG / JPEG / WebP', /image\/png|image\/jpeg|image\/webp|\.png|\.webp/i],
      ['WebM / Video', /video\/webm|\.webm|MediaRecorder/i],
      ['GIF', /gifenc|\.gif/i],
      ['HAR', /\.har\b/i],
      ['Clipboard copy', /navigator\.clipboard|writeText|CopyIcon/i],
    ]
    for (const [label, re] of formatMatchers) {
      if (re.test(raw)) formats.add(label)
    }

    // Known site targets
    const siteMatchers = [
      ['YouTube (youtube.com)', /youtube\.com/i],
      ['WhatsApp Web (web.whatsapp.com)', /whatsapp\.com/i],
      ['Instagram (instagram.com)', /instagram\.com/i],
      ['X / Twitter (x.com / twitter.com)', /\bx\.com\b|twitter\.com/i],
      ['LinkedIn (linkedin.com)', /linkedin\.com/i],
      ['Excalidraw Libraries (libraries.excalidraw.com)', /libraries\.excalidraw\.com/i],
    ]
    for (const [label, re] of siteMatchers) {
      if (re.test(raw)) sites.add(label)
    }

    // Backend API paths
    const apiRe = /['"`](\/api\/v1\/[a-zA-Z0-9_/${}-]+)['"`]/g
    let m
    while ((m = apiRe.exec(raw))) {
      apiPaths.add(m[1].replace(/\$\{[^}]+\}/g, '{id}'))
    }

    // Storage keys
    const skRe = /['"](tbx\.[a-zA-Z0-9._-]+|job_detector_[a-zA-Z0-9._-]+)['"]/g
    while ((m = skRe.exec(raw))) {
      storageKeys.add(m[1])
    }

    // Messages sent
    const msgRe = /\btype:\s*'([A-Z][A-Z0-9_]{2,})'/g
    while ((m = msgRe.exec(raw))) {
      messages.add(m[1])
    }

    // AST walk for imports, JSX tabs, buttons, headings, inputs, dialogs
    function visit(node) {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const spec = node.moduleSpecifier.text
        if (spec.startsWith('@/core/')) coreDeps.add(spec)
        if (spec.startsWith('@/features/')) featDeps.add(spec)
      }

      if (ts.isJsxElement(node)) {
        const tag = node.openingElement.tagName.getText(sf)
        const text = jsxChildrenText(node)
        if (tag === 'TabsTrigger') {
          const val = getJsxAttr(node.openingElement, 'value', sf)
          const label = text || (typeof val === 'string' ? val : '')
          if (val && typeof val === 'string') {
            tabsMap.set(val, label || val)
          }
        } else if (tag === 'Button' || tag === 'button') {
          const aria = getJsxAttr(node.openingElement, 'aria-label', sf)
          const title = getJsxAttr(node.openingElement, 'title', sf)
          const lbl = text || (typeof aria === 'string' ? aria : '') || (typeof title === 'string' ? title : '')
          if (lbl && lbl.length >= 2 && lbl.length <= 48 && !lbl.includes('{')) {
            buttons.add(lbl)
          }
        } else if (['h1', 'h2', 'h3', 'CardTitle', 'SectionTitle'].includes(tag)) {
          if (text && text.length >= 2 && text.length <= 72 && !text.includes('{')) {
            headings.add(text)
          }
        } else if (['DialogTitle', 'SheetTitle', 'AlertDialogTitle', 'DrawerTitle'].includes(tag)) {
          if (text && text.length >= 2 && text.length <= 72) modals.add(text)
        } else if (tag === 'Label') {
          if (text && text.length >= 2 && text.length <= 48) inputs.add(text)
        }
      } else if (ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(sf)
        if (['Input', 'Textarea', 'input', 'textarea', 'SelectTrigger'].includes(tag)) {
          const ph = getJsxAttr(node, 'placeholder', sf)
          const aria = getJsxAttr(node, 'aria-label', sf)
          const lbl = (typeof ph === 'string' && ph) || (typeof aria === 'string' && aria)
          if (lbl && lbl.length >= 2 && lbl.length <= 64) inputs.add(lbl)
        }
      }

      ts.forEachChild(node, visit)
    }

    visit(sf)
  }

  // Merge tabs from searchEntries too
  for (const se of tool.searchEntries || []) {
    if (se?.params?.tab && se.fallbackLabel && !tabsMap.has(se.params.tab)) {
      tabsMap.set(se.params.tab, se.fallbackLabel)
    }
  }

  const bgFiles = new Set()
  for (const msg of messages) {
    for (const h of handlersByType[msg] || []) bgFiles.add(h)
  }

  result.tabs = [...tabsMap.entries()].map(([id, label]) => ({ id, label }))
  result.buttons = [...buttons].slice(0, 24)
  result.headings = [...headings].slice(0, 16)
  result.inputs = [...inputs].slice(0, 16)
  result.modalsAndDrawers = [...modals].slice(0, 12)
  result.exportsAndFormats = [...formats]
  result.supportedSites = [...sites]
  result.messagesSent = [...messages].sort()
  result.backgroundHandlers = [...bgFiles].sort()
  result.backendPaths = [...apiPaths].sort()
  result.storageKeys = [...storageKeys].sort()
  result.coreDependencies = [...coreDeps].sort()
  result.featureDependencies = [...featDeps].sort()
  return result
}

function discoverOpenApi() {
  let spec = null
  const venvWin = join(REPO_ROOT, 'server/.venv/Scripts/python.exe')
  const venvPosix = join(REPO_ROOT, 'server/.venv/bin/python')
  const pyCmd = existsSync(venvWin) ? venvWin : existsSync(venvPosix) ? venvPosix : null
  if (pyCmd) {
    const res = spawnSync(pyCmd, ['-m', 'app.cli', 'openapi'], {
      cwd: join(REPO_ROOT, 'server'),
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
    })
    if (res.status === 0 && res.stdout.trim().startsWith('{')) {
      try {
        spec = JSON.parse(res.stdout)
      } catch {
        spec = null
      }
    }
  }
  if (!spec) {
    const openapiPath = join(REPO_ROOT, 'src/generated/backend/openapi.json')
    if (!existsSync(openapiPath)) return { version: null, endpoints: [], byTag: {} }
    spec = JSON.parse(readFileSync(openapiPath, 'utf8'))
  }
  const endpoints = []
  const byTag = {}

  for (const [path, methods] of Object.entries(spec.paths || {})) {
    for (const [method, op] of Object.entries(methods || {})) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method.toLowerCase())) continue
      const tags = Array.isArray(op.tags) && op.tags.length ? op.tags : ['untagged']
      const reqRef = op.requestBody?.content?.['application/json']?.schema?.$ref || null
      const reqSchemaName = reqRef ? reqRef.split('/').pop() : null
      const reqProps = reqSchemaName ? Object.keys(spec.components?.schemas?.[reqSchemaName]?.properties || {}) : []
      const okCode = Object.keys(op.responses || {}).find((c) => c.startsWith('2')) || '200'
      const resContent = op.responses?.[okCode]?.content || {}
      const contentType = Object.keys(resContent)[0] || 'application/json'
      const resSchema = resContent[contentType]?.schema || null
      const resRef = resSchema?.$ref || resSchema?.items?.$ref || null

      const ep = {
        method: method.toUpperCase(),
        path,
        tags,
        operationId: op.operationId || null,
        summary: op.summary || '',
        access: op['x-bt-access'] || (op.security ? 'authenticated' : 'public'),
        requestSchema: reqSchemaName,
        requestFields: reqProps,
        responseStatus: okCode,
        responseContentType: contentType,
        responseSchema: resRef ? resRef.split('/').pop() : null,
      }
      endpoints.push(ep)
      for (const t of tags) {
        if (!byTag[t]) byTag[t] = []
        byTag[t].push(ep)
      }
    }
  }

  return {
    title: spec.info?.title || 'Browser Tool Box API',
    version: spec.info?.version || '0.1.0',
    endpointCount: endpoints.length,
    endpoints,
    byTag,
  }
}

function discoverBackendViaPython() {
  const scriptPath = join(REPO_ROOT, 'scripts/rag/inspect_server.py')
  const venvWin = join(REPO_ROOT, 'server/.venv/Scripts/python.exe')
  const venvPosix = join(REPO_ROOT, 'server/.venv/bin/python')
  const attempts = [
    ...(existsSync(venvWin) ? [[venvWin, [scriptPath]]] : []),
    ...(existsSync(venvPosix) ? [[venvPosix, [scriptPath]]] : []),
    ['uv', ['run', '--directory', join(REPO_ROOT, 'server'), 'python', scriptPath]],
    ['python', [scriptPath]],
  ]
  for (const [cmd, args] of attempts) {
    const res = spawnSync(cmd, args, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
    })
    if (res.status === 0 && res.stdout.trim()) {
      return JSON.parse(res.stdout)
    }
  }
  throw new Error('Failed to inspect Python backend via scripts/rag/inspect_server.py')
}

export function discoverCodebase() {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'))
  const { sections, categoryToSection, homeSectionIds } = discoverSections()
  const categories = discoverCategories()
  const workspaces = discoverWorkspaces()
  const legacyRoutes = discoverLegacyRoutes()
  const searchEntriesMap = discoverSearchEntries()
  const i18nOverrides = discoverToolI18nOverrides()
  const chromeMessages = discoverChromeMessages()
  const manifest = discoverManifest()
  const messaging = discoverBackgroundAndMessaging()
  const openapi = discoverOpenApi()
  const backend = discoverBackendViaPython()

  // Merge any live AST-discovered routes not yet present in openapi.json
  const seenRouteKeys = new Set(openapi.endpoints.map((ep) => `${ep.method} ${ep.path}`))
  for (const mod of backend.modules) {
    for (const r of mod.ast_routes || []) {
      const key = `${r.method} ${r.path}`
      if (seenRouteKeys.has(key)) continue
      seenRouteKeys.add(key)
      const ep = {
        method: r.method,
        path: r.path,
        tags: [mod.info.id],
        operationId: r.operationId || null,
        summary: '',
        access: 'authenticated',
        requestSchema: null,
        requestFields: [],
        responseStatus: '200',
        responseContentType: 'application/json',
        responseSchema: null,
      }
      openapi.endpoints.push(ep)
      openapi.endpointCount = openapi.endpoints.length
      if (!openapi.byTag[mod.info.id]) openapi.byTag[mod.info.id] = []
      openapi.byTag[mod.info.id].push(ep)
    }
  }

  // 1. Discover all tools from registries and feature contributions
  const registryFiles = walkFiles(join(REPO_ROOT, 'src/modules'), (f) => f.endsWith('registry.ts')).sort()
  const contributionFiles = [
    ...walkFiles(join(REPO_ROOT, 'src/tools'), (f) => f.endsWith('contribution.ts')),
    ...walkFiles(join(REPO_ROOT, 'src/features'), (f) => f.endsWith('contribution.ts')),
  ].sort()

  const toolsById = new Map()
  const contributions = []

  for (const regFile of registryFiles) {
    const { tools } = extractDefineTools(regFile)
    for (const tool of tools) {
      toolsById.set(tool.id, tool)
    }
  }

  for (const contribFile of contributionFiles) {
    const { tools, featureMeta } = extractDefineTools(contribFile)
    if (featureMeta) contributions.push(featureMeta)
    for (const tool of tools) {
      const mergedRequires = {
        ...(featureMeta?.requires || {}),
        ...(tool.requires || {}),
      }
      toolsById.set(tool.id, {
        ...tool,
        contributionId: featureMeta?.id || null,
        contributionFile: rel(contribFile),
        requires: Object.keys(mergedRequires).length ? mergedRequires : tool.requires,
      })
    }
    if (featureMeta?.importsAiRegistry) {
      for (const [id, tool] of toolsById.entries()) {
        if (tool.registryFile === 'src/modules/ai/registry.ts') {
          toolsById.set(id, {
            ...tool,
            contributionId: featureMeta.id,
            contributionFile: rel(contribFile),
            requires: {
              ...(featureMeta.requires || {}),
              ...(tool.requires || {}),
              ...(featureMeta.extraRequires || {}),
            },
          })
        }
      }
    }
  }

  // Verify against all Tool.tsx files on disk
  const allToolTsxFiles = walkFiles(join(REPO_ROOT, 'src/tools'), (f) => f.endsWith('Tool.tsx'))
    .map(rel)
    .sort()

  const sectionByToolId = new Map()
  for (const s of sections) {
    for (const tid of s.toolIds || []) sectionByToolId.set(tid, s)
  }
  const sectionById = new Map(sections.map((s) => [s.id, s]))
  const categoryById = new Map(categories.map((c) => [c.id, c]))

  const workspaceByMember = new Map()
  for (const ws of workspaces) {
    workspaceByMember.set(ws.id, ws)
    for (const v of ws.views || []) workspaceByMember.set(v.toolId, ws)
  }

  const legacyByTool = new Map()
  for (const [oldRoute, tid] of Object.entries(legacyRoutes)) {
    if (!legacyByTool.has(tid)) legacyByTool.set(tid, [])
    legacyByTool.get(tid).push(oldRoute)
  }

  // Enrich each discovered tool
  const tools = [...toolsById.values()]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((raw) => {
      const i18nName = i18nOverrides[`tools.${raw.id}.name`]
      const i18nDesc = i18nOverrides[`tools.${raw.id}.description`]
      const searchEntries = raw.searchEntries || searchEntriesMap[raw.id] || []
      const explicitSection = sectionByToolId.get(raw.id)
      const fallbackSectionId = categoryToSection[raw.category]
      const section = explicitSection || (fallbackSectionId ? sectionById.get(fallbackSectionId) : null)
      const category = categoryById.get(raw.category) || { id: raw.category, name: raw.category, description: '' }
      const workspace = workspaceByMember.get(raw.id) || null
      const isWorkspaceHub = workspace ? workspace.id === raw.id : false
      const isWorkspaceChild = workspace ? workspace.id !== raw.id : false
      const workspaceView = workspace?.views?.find((v) => v.toolId === raw.id) || null

      const enrichedBase = {
        ...raw,
        name: i18nName || raw.name,
        description: i18nDesc || raw.description,
        searchEntries,
      }
      const inspection = inspectToolSourceTree(enrichedBase, messaging.handlersByType)

      // Determine backend module link
      let backendModule = null
      if (raw.id === 'career.job-assistant') backendModule = 'job_assistant'
      else if (raw.id === 'ai.assistant') backendModule = 'chat'
      else if (raw.id === 'admin.console') backendModule = 'admin'
      else if (inspection.backendPaths.length > 0) {
        const prefix = inspection.backendPaths[0].split('/')[3]
        backendModule = prefix === 'ja' ? 'job_assistant' : prefix
      }

      return {
        id: raw.id,
        slug: raw.id.replace(/[^a-z0-9]+/gi, '_').toLowerCase(),
        name: enrichedBase.name,
        description: enrichedBase.description,
        category: category.id,
        categoryName: category.name,
        categoryDescription: category.description,
        sectionId: section?.id || null,
        sectionName: section?.name || null,
        homeSection: raw.homeSection || null,
        toolkitGroup: raw.toolkitGroup || raw.category,
        route: raw.route,
        legacyRoutes: legacyByTool.get(raw.id) || [],
        status: raw.status || 'active',
        capabilities: raw.capabilities || [],
        keywords: raw.keywords || [],
        aliases: raw.aliases || [],
        permissions: raw.permissions || [],
        shortcut: raw.shortcut || null,
        requires: raw.requires || null,
        registryFile: raw.registryFile,
        contributionFile: raw.contributionFile || null,
        entryFile: raw.entryFile,
        workspace: workspace
          ? {
              id: workspace.id,
              isHub: isWorkspaceHub,
              isChild: isWorkspaceChild,
              viewLabel: workspaceView?.label || null,
              siblingToolIds: workspace.views.map((v) => v.toolId).filter((id) => id !== raw.id),
              views: workspace.views.map((v) => ({ key: v.key, toolId: v.toolId, label: v.label })),
            }
          : null,
        searchEntries,
        backendModule,
        inspection,
      }
    })

  // Cross-check tool.tsx coverage
  const registeredEntries = new Set(tools.map((t) => t.entryFile).filter(Boolean))
  const unregisteredToolFiles = allToolTsxFiles.filter((f) => !registeredEntries.has(f))

  // File coverage stats
  const allSrcFiles = walkFiles(join(REPO_ROOT, 'src'), (f) => /\.(ts|tsx|css|json)$/.test(f)).map(rel)
  const allTestFiles = walkFiles(join(REPO_ROOT, 'tests'), (f) => /\.(ts|tsx|mjs)$/.test(f)).map(rel)
  const allDocFiles = walkFiles(join(REPO_ROOT, 'docs'), (f) => f.endsWith('.md')).map(rel)
  const vendorMsimCount = existsSync(join(REPO_ROOT, 'vendor/mobile-simulator'))
    ? walkFiles(join(REPO_ROOT, 'vendor/mobile-simulator'), () => true).length
    : 0
  const publicFramesCount = existsSync(join(REPO_ROOT, 'public/frames'))
    ? walkFiles(join(REPO_ROOT, 'public/frames'), () => true).length
    : 0

  return {
    generatedAt: new Date().toISOString(),
    appVersion: pkg.version,
    appName: chromeMessages.extName?.message || 'One Panel (Browser Tool Box)',
    appDescription: chromeMessages.extDescription?.message || '',
    sections,
    homeSectionIds,
    categories,
    workspaces,
    legacyRoutes,
    contributions,
    tools,
    manifest,
    messaging,
    openapi,
    backend,
    coverage: {
      frontendSourceFilesCount: allSrcFiles.length,
      frontendToolEntryFilesCount: allToolTsxFiles.length,
      registeredToolsCount: tools.length,
      unregisteredToolFiles,
      frontendTestFilesCount: allTestFiles.length,
      docsFilesCount: allDocFiles.length,
      serverAppFilesCount: backend.files_inspected.server_app.length,
      serverTestFilesCount: backend.files_inspected.server_tests.length,
      backendModulesCount: backend.modules.length,
      databaseTablesCount: backend.tables.length,
      openapiEndpointsCount: openapi.endpointCount,
      excludedTrees: [
        {
          path: 'vendor/mobile-simulator/**',
          fileCount: vendorMsimCount,
          reason: 'Frozen vendored upstream Mobile Simulator core (read-only rule; documented via src/tools/design/responsive-viewer and src/simulator-host/)',
        },
        {
          path: 'public/frames/**',
          fileCount: publicFramesCount,
          reason: 'Synced static device frame assets from vendored Mobile Simulator',
        },
        {
          path: 'server/.env',
          fileCount: existsSync(join(REPO_ROOT, 'server/.env')) ? 1 : 0,
          reason: 'Local runtime secrets excluded from RAG knowledge',
        },
        {
          path: 'server/var/**',
          fileCount: 0,
          reason: 'Runtime SQLite DB, HNSW vector index, and uploaded files',
        },
        {
          path: 'node_modules/**, server/.venv/**, dist/**',
          fileCount: 0,
          reason: 'Third-party dependencies and build outputs',
        },
      ],
    },
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = discoverCodebase()
  console.log(
    JSON.stringify(
      {
        appVersion: data.appVersion,
        tools: data.tools.length,
        unregisteredToolFiles: data.coverage.unregisteredToolFiles,
        backendModules: data.backend.modules.length,
        tables: data.backend.tables.length,
        endpoints: data.openapi.endpointCount,
        messageTypes: data.messaging.messageTypeCount,
      },
      null,
      2,
    ),
  )
}
