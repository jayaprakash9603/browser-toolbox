import { z } from 'zod'

import { ICON_IDS } from './icons'
import { LIMITS } from './limits'
import {
  FORMAT_ID,
  SCHEMA_VERSION,
  DASH_STYLES,
  ARROW_MODES,
  LAYOUTS,
  TASK_STATUSES,
  THEME_IDS,
} from './types'
import type { IssueCode } from './errors'

/** Raw shapes after zod validation. Unknown keys are kept (looseObject) so normalization can report them. */
export interface RawTask {
  status: (typeof TASK_STATUSES)[number]
  progress?: number
  priority?: 1 | 2 | 3
  due?: string
  [key: string]: unknown
}

export interface RawLink {
  url?: string
  topic?: string
  [key: string]: unknown
}

export interface RawImage {
  src: string
  width?: number
  height?: number
  [key: string]: unknown
}

export interface RawStyle {
  fill?: string
  color?: string
  fontWeight?: 400 | 700
  fontSize?: number
  [key: string]: unknown
}

export interface RawTopic {
  id?: string
  text: string
  children?: RawTopic[]
  notes?: string
  task?: RawTask
  icons?: string[]
  tags?: string[]
  link?: RawLink
  image?: RawImage
  style?: RawStyle
  collapsed?: boolean
  extensions?: Record<string, unknown>
  [key: string]: unknown
}

export interface RawRelation {
  id?: string
  from: string
  to: string
  label?: string
  arrows?: (typeof ARROW_MODES)[number]
  dash?: (typeof DASH_STYLES)[number]
  extensions?: Record<string, unknown>
  [key: string]: unknown
}

export interface RawDocument {
  format: typeof FORMAT_ID
  schemaVersion: typeof SCHEMA_VERSION
  title?: string
  layout?: (typeof LAYOUTS)[number]
  theme?: (typeof THEME_IDS)[number]
  root: RawTopic
  relations?: RawRelation[]
  extensions?: Record<string, unknown>
  [key: string]: unknown
}

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/
const ASSET_REF = /^asset:[a-f0-9]{64}$/
const ALLOWED_LINK_PROTOCOLS = new Set(['https:', 'http:', 'mailto:'])

/** Error codes carried on zod custom issues, read back in `mapZodIssue`. */
export type CustomIssueParams = { mindmapCode: IssueCode }

function isValidCalendarDate(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

const idSchema = z.string().regex(ID_PATTERN)

const styleSchema = z.looseObject({
  fill: z.string().regex(HEX_COLOR).optional(),
  color: z.string().regex(HEX_COLOR).optional(),
  fontWeight: z.union([z.literal(400), z.literal(700)]).optional(),
  fontSize: z.number().int().min(10).max(32).optional(),
})

const taskSchema = z
  .looseObject({
    status: z.enum(TASK_STATUSES),
    progress: z.number().int().min(0).max(100).optional(),
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    due: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.due !== undefined && !isValidCalendarDate(value.due)) {
      ctx.addIssue({
        code: 'custom',
        message: 'due must be a real calendar date in YYYY-MM-DD form',
        params: { mindmapCode: 'INVALID_TYPE' } satisfies CustomIssueParams,
      })
    }
  })

const linkSchema = z
  .looseObject({
    url: z.string().max(LIMITS.maxUrlLength).optional(),
    topic: idSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const count = Number(value.url !== undefined) + Number(value.topic !== undefined)
    if (count !== 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'link needs exactly one of url or topic',
        params: { mindmapCode: 'INVALID_TYPE' } satisfies CustomIssueParams,
      })
      return
    }
    if (value.url !== undefined) {
      let protocol: string
      try {
        protocol = new URL(value.url).protocol
      } catch {
        ctx.addIssue({
          code: 'custom',
          message: 'link url is not a valid URL',
          params: { mindmapCode: 'INVALID_TYPE' } satisfies CustomIssueParams,
        })
        return
      }
      if (!ALLOWED_LINK_PROTOCOLS.has(protocol)) {
        ctx.addIssue({
          code: 'custom',
          message: `link scheme ${protocol} is not allowed`,
          hint: 'Use https, http, or mailto links.',
          params: { mindmapCode: 'UNSAFE_URL' } satisfies CustomIssueParams,
        })
      }
    }
  })

const imageSchema = z
  .looseObject({
    src: z
      .string()
      .min(1)
      .max(LIMITS.maxImageBytes * 2),
    width: z.number().int().min(1).max(8192).optional(),
    height: z.number().int().min(1).max(8192).optional(),
  })
  .superRefine((value, ctx) => {
    if (ASSET_REF.test(value.src)) return
    const match = DATA_IMAGE.exec(value.src)
    if (!match) {
      ctx.addIssue({
        code: 'custom',
        message: 'image src must be a PNG, JPEG, WEBP, or GIF data URI or an asset reference',
        hint: 'Remote image URLs are blocked to keep the map offline.',
        params: { mindmapCode: 'UNSAFE_URL' } satisfies CustomIssueParams,
      })
      return
    }
    const decodedBytes = Math.floor((match[2].length * 3) / 4)
    if (decodedBytes > LIMITS.maxImageBytes) {
      ctx.addIssue({
        code: 'custom',
        message: 'image is larger than 1 MB',
        params: { mindmapCode: 'LIMIT_EXCEEDED' } satisfies CustomIssueParams,
      })
    }
  })

const iconsSchema = z
  .array(z.string())
  .max(LIMITS.maxIcons)
  .superRefine((values, ctx) => {
    values.forEach((value, index) => {
      if (!ICON_IDS.includes(value)) {
        ctx.addIssue({
          code: 'custom',
          message: `unknown icon "${value}"`,
          path: [index],
          hint: `Use one of: ${ICON_IDS.join(', ')}.`,
          params: { mindmapCode: 'INVALID_TYPE' } satisfies CustomIssueParams,
        })
      }
    })
  })

export const topicSchema: z.ZodType<RawTopic> = z.lazy(() =>
  z.looseObject({
    id: idSchema.optional(),
    text: z.string().min(1).max(LIMITS.maxTopicTextLength),
    children: z.array(topicSchema).optional(),
    notes: z.string().max(LIMITS.maxNotesLength).optional(),
    task: taskSchema.optional(),
    icons: iconsSchema.optional(),
    tags: z.array(z.string().min(1).max(LIMITS.maxTagLength)).max(LIMITS.maxTags).optional(),
    link: linkSchema.optional(),
    image: imageSchema.optional(),
    style: styleSchema.optional(),
    collapsed: z.boolean().optional(),
    extensions: z.record(z.string(), z.unknown()).optional(),
  }),
) as z.ZodType<RawTopic>

const relationSchema = z.looseObject({
  id: idSchema.optional(),
  from: idSchema,
  to: idSchema,
  label: z.string().max(LIMITS.maxRelationLabelLength).optional(),
  arrows: z.enum(ARROW_MODES).optional(),
  dash: z.enum(DASH_STYLES).optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
})

export const documentSchema = z.looseObject({
  format: z.literal(FORMAT_ID),
  schemaVersion: z.literal(SCHEMA_VERSION),
  title: z.string().min(1).max(LIMITS.maxTitleLength).optional(),
  layout: z.enum(LAYOUTS).optional(),
  theme: z.enum(THEME_IDS).optional(),
  root: topicSchema,
  relations: z.array(relationSchema).max(LIMITS.maxRelations).optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
})

/** Maps a zod issue to one of our codes. `missing` is true when the input key was absent. */
export function codeForZodIssue(issue: {
  code: string
  origin?: string
  input?: unknown
  message?: string
  params?: Record<string, unknown>
}): IssueCode {
  const custom = issue.params as Partial<CustomIssueParams> | undefined
  if (issue.code === 'custom' && custom?.mindmapCode) return custom.mindmapCode
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'MISSING_REQUIRED' : 'INVALID_TYPE'
    case 'too_big':
      return issue.origin === 'array' ? 'LIMIT_EXCEEDED' : 'OUT_OF_RANGE'
    case 'too_small':
      return 'OUT_OF_RANGE'
    case 'invalid_value':
    case 'invalid_format':
    default:
      return 'INVALID_TYPE'
  }
}
