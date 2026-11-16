import { sceneText } from '@excaliself/features/drawings/search'

import {
  createDrawingRecord,
  createFolderRecord,
  isSamplesSeeded,
  markSamplesSeeded,
  putDrawing,
  putFolder,
  type DrawDrawing,
  type DrawFolder,
} from '@/core/draw'

type Element = Record<string, unknown>

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export const SAMPLE_FOLDERS = {
  design: 'sample-folder-design',
  hiring: 'sample-folder-hiring',
  infrastructure: 'sample-folder-infrastructure',
  product: 'sample-folder-product',
  research: 'sample-folder-research',
} as const

function base(partial: Element): Element {
  return {
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 3 },
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
    ...partial,
  }
}

function box(id: string, x: number, y: number, w: number, h: number, fill: string, seed: number): Element {
  return base({
    id,
    type: 'rectangle',
    x,
    y,
    width: w,
    height: h,
    backgroundColor: fill,
    seed,
    versionNonce: seed,
  })
}

function oval(id: string, x: number, y: number, w: number, h: number, fill: string, seed: number): Element {
  return base({
    id,
    type: 'ellipse',
    x,
    y,
    width: w,
    height: h,
    backgroundColor: fill,
    roundness: { type: 2 },
    seed,
    versionNonce: seed,
  })
}

function label(id: string, x: number, y: number, text: string, width: number, seed: number): Element {
  return base({
    id,
    type: 'text',
    x,
    y,
    width,
    height: 28,
    text,
    originalText: text,
    fontSize: 16,
    fontFamily: 1,
    textAlign: 'center',
    verticalAlign: 'middle',
    baseline: 22,
    lineHeight: 1.25,
    containerId: null,
    autoResize: true,
    roundness: null,
    seed,
    versionNonce: seed,
  })
}

function arrow(id: string, x: number, y: number, points: number[][], seed: number): Element {
  const last = points[points.length - 1] ?? [0, 0]
  return base({
    id,
    type: 'arrow',
    x,
    y,
    width: last[0],
    height: last[1],
    points,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: 'arrow',
    elbowed: false,
    roundness: { type: 2 },
    seed,
    versionNonce: seed,
  })
}

function pack(elements: Element[]) {
  return JSON.stringify({
    type: 'excalidraw',
    version: 2,
    source: 'https://excalidraw.com',
    elements,
    appState: { viewBackgroundColor: '#ffffff' },
  })
}

function drawing(partial: {
  id: string
  name: string
  folderId: string | null
  starred?: boolean
  updatedAt: number
  elements: Element[]
}): DrawDrawing {
  const data = pack(partial.elements)
  return createDrawingRecord({
    id: partial.id,
    name: partial.name,
    folderId: partial.folderId,
    starred: partial.starred,
    searchText: sceneText(partial.elements),
    data,
    createdAt: partial.updatedAt,
    updatedAt: partial.updatedAt,
  })
}

export function buildSampleLibrary(now = Date.now()): { folders: DrawFolder[]; drawings: DrawDrawing[] } {
  const folders: DrawFolder[] = [
    createFolderRecord({ id: SAMPLE_FOLDERS.design, name: 'Design', createdAt: now - 20 * DAY, updatedAt: now }),
    createFolderRecord({ id: SAMPLE_FOLDERS.hiring, name: 'Hiring', createdAt: now - 18 * DAY, updatedAt: now }),
    createFolderRecord({
      id: SAMPLE_FOLDERS.infrastructure,
      name: 'Infrastructure',
      createdAt: now - 16 * DAY,
      updatedAt: now,
    }),
    createFolderRecord({ id: SAMPLE_FOLDERS.product, name: 'Product', createdAt: now - 14 * DAY, updatedAt: now }),
    createFolderRecord({ id: SAMPLE_FOLDERS.research, name: 'Research', createdAt: now - 12 * DAY, updatedAt: now }),
  ]

  const drawings: DrawDrawing[] = [
    drawing({
      id: 'sample-data-model',
      name: 'Data model',
      folderId: SAMPLE_FOLDERS.infrastructure,
      starred: true,
      updatedAt: now - 2 * HOUR,
      elements: [
        box('u', 40, 40, 150, 70, '#a5d8ff', 11),
        label('ut', 55, 61, 'Users', 120, 12),
        box('o', 280, 40, 150, 70, '#ffd8a8', 13),
        label('ot', 295, 61, 'Orders', 120, 14),
        box('i', 160, 180, 150, 70, '#b2f2bb', 15),
        label('it', 175, 201, 'Order items', 120, 16),
        arrow('a1', 190, 75, [[0, 0], [90, 0]], 17),
        arrow('a2', 235, 110, [[0, 0], [0, 70]], 18),
      ],
    }),
    drawing({
      id: 'sample-order-states',
      name: 'Order states',
      folderId: SAMPLE_FOLDERS.infrastructure,
      starred: true,
      updatedAt: now - 5 * HOUR,
      elements: [
        oval('s1', 20, 70, 120, 64, '#b2f2bb', 21),
        label('l1', 30, 88, 'Pending', 100, 22),
        oval('s2', 180, 70, 120, 64, '#ffec99', 23),
        label('l2', 190, 88, 'Paid', 100, 24),
        oval('s3', 340, 70, 130, 64, '#ffc9c9', 25),
        label('l3', 350, 88, 'Shipped', 110, 26),
        arrow('a1', 140, 102, [[0, 0], [40, 0]], 27),
        arrow('a2', 300, 102, [[0, 0], [40, 0]], 28),
      ],
    }),
    drawing({
      id: 'sample-settings-wireframe',
      name: 'Settings wireframe',
      folderId: SAMPLE_FOLDERS.design,
      starred: true,
      updatedAt: now - 1 * DAY,
      elements: [
        box('nav', 40, 30, 120, 220, '#e7f5ff', 31),
        label('nt', 50, 48, 'Nav', 100, 32),
        label('np', 50, 90, 'Profile', 100, 33),
        label('na', 50, 124, 'Appearance', 100, 34),
        box('main', 180, 30, 260, 220, '#fff4e6', 35),
        label('mt', 210, 70, 'Account', 200, 36),
        box('field', 210, 120, 200, 40, '#ffffff', 37),
        label('ft', 220, 126, 'Display name', 180, 38),
      ],
    }),
    drawing({
      id: 'sample-pricing-page',
      name: 'Pricing page',
      folderId: SAMPLE_FOLDERS.design,
      updatedAt: now - 2 * DAY,
      elements: [
        box('p1', 20, 40, 130, 200, '#f1f3f5', 41),
        label('t1', 30, 70, 'Free', 110, 42),
        label('c1', 30, 120, '$0', 110, 43),
        box('p2', 170, 20, 150, 240, '#d0bfff', 44),
        label('t2', 185, 60, 'Pro', 120, 45),
        label('c2', 185, 110, '$12', 120, 46),
        box('p3', 340, 40, 130, 200, '#f1f3f5', 47),
        label('t3', 350, 70, 'Team', 110, 48),
        label('c3', 350, 120, '$29', 110, 49),
      ],
    }),
    drawing({
      id: 'sample-launch-checklist',
      name: 'Launch checklist',
      folderId: SAMPLE_FOLDERS.product,
      updatedAt: now - 3 * DAY,
      elements: [
        box('c1', 80, 30, 280, 56, '#b2f2bb', 51),
        label('l1', 100, 44, 'Docs ready', 240, 52),
        box('c2', 80, 100, 280, 56, '#ffec99', 53),
        label('l2', 100, 114, 'Changelog', 240, 54),
        box('c3', 80, 170, 280, 56, '#ffc9c9', 55),
        label('l3', 100, 184, 'Status page', 240, 56),
      ],
    }),
    drawing({
      id: 'sample-interview-notes',
      name: 'Interview notes',
      folderId: SAMPLE_FOLDERS.research,
      updatedAt: now - 5 * DAY,
      elements: [
        box('n1', 30, 40, 160, 140, '#fff3bf', 61),
        label('t1', 40, 60, 'Goals', 140, 62),
        label('b1', 40, 100, 'Faster setup', 140, 63),
        box('n2', 220, 40, 180, 140, '#d0ebff', 64),
        label('t2', 230, 60, 'Quotes', 160, 65),
        label('b2', 230, 100, 'Too many steps', 160, 66),
        box('n3', 130, 200, 170, 90, '#ffc9c9', 67),
        label('t3', 140, 230, 'Follow up', 150, 68),
      ],
    }),
    drawing({
      id: 'sample-hiring-loop',
      name: 'Hiring loop',
      folderId: SAMPLE_FOLDERS.hiring,
      updatedAt: now - 7 * DAY,
      elements: [
        oval('s1', 160, 20, 140, 64, '#a5d8ff', 71),
        label('l1', 170, 38, 'Sourced', 120, 72),
        oval('s2', 300, 120, 140, 64, '#ffec99', 73),
        label('l2', 310, 138, 'Onsite', 120, 74),
        oval('s3', 160, 220, 140, 64, '#b2f2bb', 75),
        label('l3', 170, 238, 'Offer', 120, 76),
        oval('s4', 20, 120, 140, 64, '#eebefa', 77),
        label('l4', 30, 138, 'Screen', 120, 78),
        arrow('a1', 230, 84, [[0, 0], [80, 50]], 79),
        arrow('a2', 300, 184, [[0, 0], [-80, 50]], 80),
        arrow('a3', 160, 252, [[0, 0], [-80, -50]], 81),
        arrow('a4', 90, 120, [[0, 0], [80, -50]], 82),
      ],
    }),
    drawing({
      id: 'sample-kitchen-layout',
      name: 'Kitchen layout',
      folderId: null,
      updatedAt: now - 15 * DAY,
      elements: [
        box('room', 40, 30, 380, 240, '#f8f9fa', 91),
        box('counter', 60, 50, 340, 50, '#ffe8cc', 92),
        label('cl', 150, 61, 'Counter', 160, 93),
        box('island', 150, 130, 160, 80, '#d0bfff', 94),
        label('il', 170, 156, 'Island', 120, 95),
        box('fridge', 330, 160, 70, 90, '#c5f6fa', 96),
        label('fl', 332, 190, 'Fridge', 66, 97),
      ],
    }),
  ]

  return { folders, drawings }
}

export async function seedSampleLibrary(): Promise<boolean> {
  if (await isSamplesSeeded()) return false
  const { folders, drawings } = buildSampleLibrary()
  for (const folder of folders) await putFolder(folder)
  for (const item of drawings) await putDrawing(item)
  await markSamplesSeeded()
  return true
}
