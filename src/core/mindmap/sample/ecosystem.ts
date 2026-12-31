/**
 * Deterministic generator for the "Complete Software Product Development Ecosystem" sample map.
 * Output is the app's own schema (format, schemaVersion, text, relations), so it imports without
 * conversion. The same seed always produces the same document, so the file can be regenerated and
 * compared. Used by the sample writer script and by the dataset test.
 */

export interface SampleTask {
  status: 'todo' | 'doing' | 'done' | 'blocked'
  progress?: number
  priority?: 1 | 2 | 3
  due?: string
}

export interface SampleTopic {
  id: string
  text: string
  children: SampleTopic[]
  notes?: string
  task?: SampleTask
  icons?: string[]
  tags?: string[]
  link?: { url: string } | { topic: string }
  image?: { src: string; width?: number; height?: number }
  style?: { fill?: string; color?: string; fontWeight?: 400 | 700; fontSize?: number }
  collapsed?: boolean
}

export interface SampleRelation {
  id: string
  from: string
  to: string
  label?: string
  arrows: 'end' | 'both'
  dash: 'solid' | 'dashed' | 'dotted'
}

export interface SampleDocument {
  format: 'browser-toolbox-mindmap'
  schemaVersion: 1
  title: string
  layout: 'side'
  theme: 'light'
  root: SampleTopic
  relations: SampleRelation[]
  extensions: Record<string, unknown>
}

export interface SampleStats {
  topics: number
  maxDepth: number
  relations: number
  crossBranchRelations: number
  notes: number
  longNotes: number
  tasks: number
  externalLinks: number
  styledTopics: number
  iconTopics: number
  majorBranches: number
  maxChildren: number
  largestBranchDescendants: number
}

export const SEED = 20261230
export const TITLE = 'Complete Software Product Development Ecosystem'
export const TARGET_RELATIONS = 300

const MAJORS: ReadonlyArray<{ name: string; color: string; subs: readonly string[] }> = [
  {
    name: 'Product Strategy',
    color: '#E0E7FF',
    subs: [
      'Vision and Positioning',
      'Product Goals (OKRs)',
      'Roadmap Planning',
      'Competitive Analysis',
      'Value Proposition',
      'Pricing Strategy',
      'Feature Prioritization',
      'Success Metrics',
    ],
  },
  {
    name: 'Business Planning',
    color: '#DCFCE7',
    subs: [
      'Business Model',
      'Financial Forecasting',
      'Unit Economics',
      'Budget Planning',
      'Hiring Plan',
      'Partnerships',
      'Risk Register',
      'Fundraising',
    ],
  },
  {
    name: 'Market Research',
    color: '#FEF9C3',
    subs: [
      'Market Sizing',
      'Customer Segments',
      'Trend Analysis',
      'Competitor Monitoring',
      'Survey Design',
      'Industry Reports',
      'Regional Expansion',
      'Market Entry Options',
    ],
  },
  {
    name: 'User Research',
    color: '#FCE7F3',
    subs: [
      'Interview Program',
      'Personas',
      'Usability Testing',
      'Journey Mapping',
      'Surveys and Feedback',
      'Analytics Review',
      'Accessibility Research',
      'Research Repository',
    ],
  },
  {
    name: 'UX and UI Design',
    color: '#EDE9FE',
    subs: [
      'Information Architecture',
      'Wireframing',
      'Design System',
      'Interaction Design',
      'Visual Design',
      'Prototyping',
      'Responsive Layout',
      'Design Handoff',
    ],
  },
  {
    name: 'Frontend Engineering',
    color: '#DBEAFE',
    subs: [
      'Component Architecture',
      'State Management',
      'Routing',
      'Forms and Validation',
      'Styling System',
      'Accessibility',
      'Build Tooling',
      'Client Data Fetching',
    ],
  },
  {
    name: 'Backend Engineering',
    color: '#E0F2FE',
    subs: [
      'Service Design',
      'Request Pipeline',
      'Background Jobs',
      'Caching Layer',
      'Error Handling',
      'Configuration',
      'Concurrency',
      'Rate Limiting',
    ],
  },
  {
    name: 'Database Architecture',
    color: '#CCFBF1',
    subs: [
      'Relational Schema',
      'Indexing',
      'Query Optimization',
      'Migrations',
      'Replication',
      'Backups and Recovery',
      'Sharding',
      'Data Retention',
    ],
  },
  {
    name: 'API Development',
    color: '#FFEDD5',
    subs: [
      'REST Design',
      'GraphQL Schema',
      'Versioning',
      'Authentication Tokens',
      'Pagination',
      'Webhooks',
      'API Documentation',
      'SDK Generation',
    ],
  },
  {
    name: 'Cloud Infrastructure',
    color: '#E0F7FA',
    subs: [
      'Compute',
      'Networking',
      'Storage',
      'Managed Databases',
      'Load Balancing',
      'Cost Management',
      'Multi-Region',
      'Serverless',
    ],
  },
  {
    name: 'DevOps and CI/CD',
    color: '#F3E8FF',
    subs: [
      'Source Control Workflow',
      'Build Pipelines',
      'Deployment Strategies',
      'Containers',
      'Orchestration',
      'Environment Config',
      'Release Automation',
      'Infrastructure as Code',
    ],
  },
  {
    name: 'Testing and Quality Assurance',
    color: '#FEE2E2',
    subs: [
      'Unit Testing',
      'Integration Testing',
      'End-to-End Testing',
      'Test Data',
      'Performance Testing',
      'Exploratory Testing',
      'Regression Suite',
      'Release Quality Gates',
    ],
  },
  {
    name: 'Cybersecurity',
    color: '#FECACA',
    subs: [
      'Threat Modeling',
      'Application Security',
      'Secrets Management',
      'Dependency Scanning',
      'Penetration Testing',
      'Incident Response',
      'Access Control',
      'Security Monitoring',
    ],
  },
  {
    name: 'AI and Machine Learning',
    color: '#E9D5FF',
    subs: [
      'Problem Framing',
      'Data Pipelines',
      'Model Training',
      'Model Evaluation',
      'Inference Serving',
      'Prompt Design',
      'Responsible AI',
      'Model Monitoring',
    ],
  },
  {
    name: 'Data Analytics',
    color: '#D1FAE5',
    subs: [
      'Event Tracking',
      'Data Warehouse',
      'Dashboards',
      'Cohort Analysis',
      'Funnel Analysis',
      'Data Quality',
      'Reporting',
      'Experimentation',
    ],
  },
  {
    name: 'Performance Optimization',
    color: '#FFE4E6',
    subs: [
      'Load Time',
      'Bundle Size',
      'Rendering Performance',
      'Caching Strategy',
      'Database Tuning',
      'Profiling',
      'Core Web Vitals',
      'Performance Budgets',
    ],
  },
  {
    name: 'Browser Extensions',
    color: '#FEF3C7',
    subs: [
      'Manifest and Permissions',
      'Content Scripts',
      'Background Service Worker',
      'Extension UI',
      'Storage',
      'Messaging',
      'Cross-Browser Support',
      'Store Publishing',
    ],
  },
  {
    name: 'Mobile Applications',
    color: '#CFFAFE',
    subs: [
      'Native vs Cross-Platform',
      'Offline Support',
      'Push Notifications',
      'App Store Release',
      'Device Testing',
      'Mobile Auth',
      'Deep Linking',
      'Mobile Performance',
    ],
  },
  {
    name: 'Desktop Applications',
    color: '#E2E8F0',
    subs: [
      'Electron or Tauri',
      'Auto Updates',
      'Native Menus',
      'File System Access',
      'Packaging',
      'Code Signing',
      'Multi-Window',
      'Desktop Telemetry',
    ],
  },
  {
    name: 'Team Management',
    color: '#FDE68A',
    subs: [
      'Hiring',
      'Onboarding',
      'Roles and Ownership',
      'Career Growth',
      'Performance Reviews',
      'Team Rituals',
      'Remote Collaboration',
      'Burnout Prevention',
    ],
  },
  {
    name: 'Project Management',
    color: '#BFDBFE',
    subs: [
      'Scope Definition',
      'Estimation',
      'Sprint Planning',
      'Milestones',
      'Stakeholder Updates',
      'Risk Tracking',
      'Dependency Mapping',
      'Retrospectives',
    ],
  },
  {
    name: 'Documentation',
    color: '#D9F99D',
    subs: [
      'User Guides',
      'API Reference',
      'Architecture Decision Records',
      'Onboarding Docs',
      'Release Notes',
      'Runbooks',
      'Style Guide',
      'Docs Hosting',
    ],
  },
  {
    name: 'Marketing',
    color: '#FBCFE8',
    subs: [
      'Brand Identity',
      'Content Strategy',
      'SEO',
      'Paid Acquisition',
      'Email Campaigns',
      'Social Media',
      'Launch Campaigns',
      'Community Building',
    ],
  },
  {
    name: 'Sales',
    color: '#FED7AA',
    subs: [
      'Lead Generation',
      'Sales Funnel',
      'Demos',
      'Pricing Negotiation',
      'CRM Setup',
      'Enterprise Deals',
      'Partner Sales',
      'Sales Enablement',
    ],
  },
  {
    name: 'Customer Support',
    color: '#A7F3D0',
    subs: [
      'Help Center',
      'Ticket Workflow',
      'Support SLAs',
      'Chatbot Triage',
      'Feedback Loop',
      'Escalations',
      'Support Tooling',
      'Customer Success',
    ],
  },
  {
    name: 'Monetization',
    color: '#FEF08A',
    subs: [
      'Subscription Plans',
      'Free Tier Design',
      'In-App Purchases',
      'Usage Billing',
      'Discounts and Promotions',
      'Revenue Recognition',
      'Churn Reduction',
      'Upsell Paths',
    ],
  },
  {
    name: 'Legal and Compliance',
    color: '#C7D2FE',
    subs: [
      'Terms of Service',
      'Privacy Policy',
      'GDPR',
      'Data Protection',
      'Licensing',
      'Open Source Compliance',
      'Accessibility Law',
      'Audit Trails',
    ],
  },
  {
    name: 'Product Launch',
    color: '#FBB6CE',
    subs: [
      'Launch Checklist',
      'Beta Program',
      'Launch Readiness',
      'Press Kit',
      'Launch Day Operations',
      'Feature Flags',
      'Rollback Plan',
      'Post-Launch Review',
    ],
  },
  {
    name: 'Maintenance',
    color: '#D6D3D1',
    subs: [
      'Dependency Upgrades',
      'Bug Triage',
      'Technical Debt',
      'Monitoring and Alerts',
      'On-Call',
      'Deprecations',
      'Security Patches',
      'Capacity Planning',
    ],
  },
  {
    name: 'Future Innovation',
    color: '#BAE6FD',
    subs: [
      'Emerging Tech Scan',
      'Experiments',
      'Platform Extensibility',
      'Plugin Ecosystem',
      'Automation',
      'Edge Computing',
      'Next-Gen Interfaces',
      'Sustainability',
    ],
  },
]

const ASPECTS = [
  'Goals and success criteria',
  'Key decisions',
  'Tooling and vendors',
  'Risks and mitigations',
  'Owners and timeline',
  'Open questions',
  'Checklist',
  'Dependencies',
  'Metrics to track',
  'Lessons learned',
]

const SENTENCES = [
  'Define the outcome first, then choose the smallest change that proves it.',
  'Capture the decision and its reason so the next team does not have to rediscover it.',
  'This connects to the release checklist, so changes here need an owner on both sides.',
  'Measure before and after; a change that cannot be measured cannot be defended.',
  'The main risk is drift between the documented process and what people actually do.',
  'Keep the scope narrow for the first iteration and widen it only after real usage data.',
  'Dependencies on external vendors should have a fallback plan and a named contact.',
  'Security and privacy requirements apply from the first sprint, not only before launch.',
  'Review this quarterly; assumptions about users and costs age faster than the code.',
  'Document failure modes next to the happy path so on-call engineers can act quickly.',
  'Avoid premature optimisation, but record where the expected bottlenecks are.',
  'Accessibility checks belong in the same review as visual design, not after it.',
]

const URLS = [
  'https://developer.mozilla.org/en-US/docs/Web',
  'https://react.dev/',
  'https://nodejs.org/docs/latest/api/',
  'https://www.postgresql.org/docs/',
  'https://kubernetes.io/docs/home/',
  'https://owasp.org/www-project-top-ten/',
  'https://docs.github.com/en/actions',
  'https://www.w3.org/WAI/standards-guidelines/wcag/',
  'https://developer.chrome.com/docs/extensions/',
  'https://web.dev/articles/vitals',
  'https://gdpr.eu/',
  'https://12factor.net/',
  'https://martinfowler.com/',
  'https://opentelemetry.io/docs/',
  'https://graphql.org/learn/',
  'https://www.iso.org/isoiec-27001-information-security.html',
]

const ICON_IDS = [
  'rocket',
  'star',
  'check',
  'warning',
  'idea',
  'pin',
  'flag',
  'calendar',
  'clock',
  'bug',
  'lock',
  'link',
  'book',
  'target',
  'fire',
  'heart',
  'question',
  'people',
  'money',
  'chart',
  'gear',
  'trophy',
  'wrench',
]
const TAGS = [
  'core',
  'q1',
  'q2',
  'risk',
  'customer',
  'infra',
  'design',
  'legal',
  'growth',
  'tech-debt',
]
const FILLS = [
  '#FEF3C7',
  '#DBEAFE',
  '#DCFCE7',
  '#FCE7F3',
  '#E0E7FF',
  '#FFEDD5',
  '#F1F5F9',
  '#CCFBF1',
]
const INKS = ['#1F2937', '#1E3A8A', '#14532D', '#7C2D12', '#4C1D95', '#831843']
const TASK_STATUS_POOL: readonly SampleTask['status'][] = [
  'todo',
  'todo',
  'doing',
  'doing',
  'done',
  'blocked',
]

function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function makeNote(rand: () => number, subject: string, sentenceCount: number): string {
  const parts: string[] = []
  for (let index = 0; index < sentenceCount; index += 1) {
    parts.push(`${subject}: ${pick(rand, SENTENCES)}`)
  }
  return parts.join(' ')
}

interface Context {
  rand: () => number
  subjectId: string
  subjectText: string
}

/** Adds the random decorations shared by leaves: notes, tasks, links, tags and styles. */
function decorate(topic: SampleTopic, ctx: Context, forceNote: boolean): SampleTopic {
  const { rand } = ctx
  if (forceNote || rand() < 0.85) {
    const roll = rand()
    const count = roll < 0.5 ? 1 : roll < 0.85 ? 3 : roll < 0.97 ? 9 : 40
    topic.notes = makeNote(rand, ctx.subjectText, count)
  }
  if (rand() < 0.35) {
    const status = pick(rand, TASK_STATUS_POOL)
    const task: SampleTask = { status }
    if (status === 'done') task.progress = 100
    if (status === 'doing') task.progress = 10 + Math.floor(rand() * 81)
    if (status === 'blocked') task.progress = 20 + Math.floor(rand() * 41)
    if (rand() < 0.8) task.priority = (1 + Math.floor(rand() * 3)) as 1 | 2 | 3
    if (rand() < 0.7)
      task.due = `2027-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}`
    topic.task = task
  }
  if (rand() < 0.2) topic.link = { url: pick(rand, URLS) }
  if (rand() < 0.02) topic.link = { topic: ctx.subjectId }
  if (rand() < 0.15) {
    // Keep the sample's seeded data stable while leaving icon metadata out of the default map.
    const count = rand() < 0.5 ? 1 : 2
    for (let index = 0; index < count; index += 1) void pick(rand, ICON_IDS)
  }
  if (rand() < 0.1) topic.tags = [pick(rand, TAGS)]
  if (rand() < 0.12) {
    topic.style = {
      fill: pick(rand, FILLS),
      color: pick(rand, INKS),
      fontWeight: rand() < 0.5 ? 400 : 700,
      fontSize: 11 + Math.floor(rand() * 8),
    }
  }
  return topic
}

const LEAF_TITLE_EXTENSION =
  ' (extended scope: quarterly review cadence, stakeholder sign-off, measurable rollback thresholds)'

function leafText(aspect: string, mi: number, si: number, li: number): string {
  if (si === 0 && li === 0) return `📌 ${aspect}`
  if (li === 2) return `${aspect} (Q${(mi % 4) + 1} 2027, v${mi + 1}.${si + 1})`
  if (li === 3 && si % 2 === 1) return `${aspect}${LEAF_TITLE_EXTENSION}`
  if (li === 4) return `${aspect} ✅ 100% & <beta> "quoted" / slash`
  if (li === 1 && si === 1) return `${aspect} (wrapped label, two visual lines in the outline)`
  return aspect
}

function buildSubtree(majorIndex: number, subIndex: number): SampleTopic {
  const major = MAJORS[majorIndex]
  const subName = major.subs[subIndex]
  const majorId = `b${pad(majorIndex + 1)}`
  const subId = `${majorId}-s${subIndex + 1}`
  const subRand = createRandom(SEED + majorIndex * 1000 + subIndex * 17)
  const subTopic: SampleTopic = {
    id: subId,
    text: subName,
    children: [],
    notes: makeNote(subRand, subName, 3),
    style: { fontWeight: 700, fontSize: 15 },
  }
  if (subIndex % 3 === 0) subTopic.collapsed = true

  for (let li = 0; li < 5; li += 1) {
    const aspect = ASPECTS[(subIndex + li) % ASPECTS.length]
    const leafId = `${subId}-l${li + 1}`
    const leaf: SampleTopic = {
      id: leafId,
      text: leafText(aspect, majorIndex, subIndex, li),
      children: [],
    }
    decorate(leaf, { rand: subRand, subjectId: subId, subjectText: subName }, false)
    if (majorIndex === 0 && subIndex === 0 && li === 1) leaf.notes = makeNote(subRand, aspect, 260)
    if (li === 0 && subIndex % 2 === 0) {
      for (let ci = 0; ci < 3; ci += 1) {
        const childId = `${leafId}-c${ci + 1}`
        const child: SampleTopic = {
          id: childId,
          text: `Option ${'ABC'[ci]}: ${aspect}`,
          children: [],
        }
        for (let gi = 0; gi < 2; gi += 1) {
          const grand: SampleTopic = {
            id: `${childId}-g${gi + 1}`,
            text: `Step ${gi + 1} for option ${'ABC'[ci]}`,
            children: [],
          }
          decorate(grand, { rand: subRand, subjectId: subId, subjectText: subName }, false)
          child.children.push(grand)
        }
        decorate(child, { rand: subRand, subjectId: subId, subjectText: subName }, false)
        leaf.children.push(child)
      }
      leaf.collapsed = true
    }
    subTopic.children.push(leaf)
  }

  if (majorIndex === 0 && subIndex === 0) {
    for (let k = 1; k <= 120; k += 1) {
      const extra: SampleTopic = {
        id: `${subId}-x${k}`,
        text: `Extra checklist item ${k}`,
        children: [],
      }
      decorate(extra, { rand: subRand, subjectId: subId, subjectText: subName }, false)
      subTopic.children.push(extra)
    }
  }
  if (majorIndex === 0 && subIndex === 1) {
    let parent = subTopic.children[0]
    for (let depth = 1; depth <= 10; depth += 1) {
      const deep: SampleTopic = {
        id: `${subId}-deep${depth}`,
        text: `Deep level ${depth}`,
        children: [],
      }
      decorate(deep, { rand: subRand, subjectId: subId, subjectText: subName }, true)
      parent.children.push(deep)
      parent = deep
    }
  }
  return subTopic
}

function buildMajor(majorIndex: number): SampleTopic {
  const major = MAJORS[majorIndex]
  const majorId = `b${pad(majorIndex + 1)}`
  const majorTopic: SampleTopic = {
    id: majorId,
    text: major.name,
    children: [],
    notes: `${major.name} covers ${major.subs.length} sub-areas. Use it as the entry point, then open each sub-branch to work through the detail.`,
    style: { fill: major.color, color: '#111827', fontWeight: 700, fontSize: 20 },
  }
  for (let si = 0; si < major.subs.length; si += 1) {
    majorTopic.children.push(buildSubtree(majorIndex, si))
  }
  return majorTopic
}

function leafIdsByMajor(majors: SampleTopic[]): string[][] {
  return majors.map((major) => {
    const ids: string[] = []
    for (const sub of major.children) {
      for (const leaf of sub.children.slice(0, 5)) ids.push(leaf.id)
    }
    return ids
  })
}

function leaf(mi: number, si: number, li: number): string {
  return `b${pad(mi)}-s${si}-l${li}`
}

const CURATED: ReadonlyArray<[string, string, string, 'end' | 'both']> = [
  [leaf(1, 1, 1), leaf(3, 1, 1), 'Informs', 'end'],
  [leaf(4, 1, 2), leaf(5, 1, 2), 'Feeds', 'end'],
  [leaf(5, 3, 1), leaf(6, 1, 1), 'Feeds', 'end'],
  [leaf(6, 2, 3), leaf(9, 1, 1), 'Calls', 'end'],
  [leaf(9, 1, 2), leaf(7, 1, 1), 'Implemented by', 'end'],
  [leaf(7, 1, 4), leaf(8, 1, 1), 'Reads from', 'end'],
  [leaf(8, 1, 3), leaf(15, 2, 1), 'Feeds', 'end'],
  [leaf(11, 1, 1), leaf(10, 1, 1), 'Provisions', 'end'],
  [leaf(13, 2, 1), leaf(11, 2, 1), 'Gates', 'both'],
  [leaf(14, 2, 1), leaf(15, 3, 1), 'Feeds', 'end'],
  [leaf(16, 1, 1), leaf(6, 5, 1), 'Improves', 'end'],
  [leaf(16, 5, 1), leaf(8, 3, 1), 'Improves', 'end'],
  [leaf(25, 5, 1), leaf(1, 8, 1), 'Shapes', 'end'],
  [leaf(23, 7, 1), leaf(28, 1, 1), 'Promotes', 'end'],
  [leaf(28, 5, 1), leaf(15, 4, 1), 'Measured by', 'end'],
  [leaf(26, 1, 1), leaf(2, 1, 1), 'Funds', 'end'],
  [leaf(27, 2, 1), leaf(8, 8, 1), 'Constrains', 'both'],
  [leaf(17, 6, 1), leaf(13, 3, 1), 'Requires', 'end'],
  [leaf(18, 1, 1), leaf(9, 3, 1), 'Consumes', 'end'],
]

const RANDOM_LABELS = [
  'Supports',
  'Depends on',
  'Validates',
  'Blocks',
  'Reuses',
  'Protects',
  'Triggers',
  'Informs',
  'Measured by',
  'Feeds',
]
const RANDOM_DASH: readonly SampleRelation['dash'][] = [
  'solid',
  'solid',
  'solid',
  'dashed',
  'dashed',
  'dotted',
]

function buildRelations(majors: SampleTopic[], rand: () => number): SampleRelation[] {
  const relations: SampleRelation[] = []
  const seen = new Set<string>()
  const add = (
    from: string,
    to: string,
    label: string,
    arrows: 'end' | 'both',
    dash: SampleRelation['dash'],
  ) => {
    if (from === to) return
    const key = `${from}>${to}`
    if (seen.has(key)) return
    seen.add(key)
    relations.push({
      id: `rel-${pad(relations.length + 1).padStart(4, '0')}`,
      from,
      to,
      label,
      arrows,
      dash,
    })
  }

  for (const [from, to, label, arrows] of CURATED) add(from, to, label, arrows, 'solid')

  const pool = leafIdsByMajor(majors)
  const owner = new Map<string, number>()
  pool.forEach((ids, mi) => ids.forEach((id) => owner.set(id, mi)))
  const all = [...owner.keys()]

  let guard = 0
  while (relations.length < TARGET_RELATIONS && guard < 100_000) {
    guard += 1
    const from = pick(rand, all)
    const to = pick(rand, all)
    if (owner.get(from) === owner.get(to)) continue
    add(from, to, pick(rand, RANDOM_LABELS), rand() < 0.2 ? 'both' : 'end', pick(rand, RANDOM_DASH))
  }
  return relations
}

export function buildEcosystem(): SampleDocument {
  const rand = createRandom(SEED)
  const majors = MAJORS.map((_, index) => buildMajor(index))
  const relations = buildRelations(majors, rand)
  return {
    format: 'browser-toolbox-mindmap',
    schemaVersion: 1,
    title: TITLE,
    layout: 'side',
    theme: 'light',
    root: {
      id: 'root',
      text: TITLE,
      notes:
        'A comprehensive map covering product development from idea to global scale. Built for testing the editor: deep branches, cross-links, notes, tasks, links and styles.',
      style: { fill: '#1E293B', color: '#F8FAFC', fontWeight: 700, fontSize: 24 },
      children: majors,
    },
    relations,
    extensions: {
      metadata: {
        id: 'software-ecosystem-001',
        description: 'Large interconnected software development mind map for editor testing',
        category: 'Software Development',
        createdAt: '2026-12-30T00:00:00.000Z',
      },
    },
  }
}

export function computeStats(document: SampleDocument): SampleStats {
  const stats: SampleStats = {
    topics: 0,
    maxDepth: 0,
    relations: document.relations.length,
    crossBranchRelations: 0,
    notes: 0,
    longNotes: 0,
    tasks: 0,
    externalLinks: 0,
    styledTopics: 0,
    iconTopics: 0,
    majorBranches: document.root.children.length,
    maxChildren: 0,
    largestBranchDescendants: 0,
  }
  const ownerOf = new Map<string, string>()

  const visit = (topic: SampleTopic, depth: number, owner: string): number => {
    stats.topics += 1
    stats.maxDepth = Math.max(stats.maxDepth, depth)
    stats.maxChildren = Math.max(stats.maxChildren, topic.children.length)
    ownerOf.set(topic.id, owner)
    if (topic.notes) {
      stats.notes += 1
      if (topic.notes.length > 1000) stats.longNotes += 1
    }
    if (topic.task) stats.tasks += 1
    if (topic.link && 'url' in topic.link) stats.externalLinks += 1
    if (topic.style) stats.styledTopics += 1
    if (topic.icons?.length) stats.iconTopics += 1
    let descendants = 0
    for (const child of topic.children) {
      descendants += 1 + visit(child, depth + 1, owner)
    }
    return descendants
  }

  visit(document.root, 0, document.root.id)
  for (const major of document.root.children) {
    const mark = (topic: SampleTopic) => {
      ownerOf.set(topic.id, major.id)
      topic.children.forEach(mark)
    }
    mark(major)
    stats.largestBranchDescendants = Math.max(stats.largestBranchDescendants, countBelow(major))
  }
  for (const relation of document.relations) {
    if (ownerOf.get(relation.from) !== ownerOf.get(relation.to)) stats.crossBranchRelations += 1
  }
  return stats
}

function countBelow(topic: SampleTopic): number {
  return topic.children.reduce((total, child) => total + 1 + countBelow(child), 0)
}
