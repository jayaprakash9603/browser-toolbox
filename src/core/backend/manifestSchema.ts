import { z } from 'zod'

const moduleEntrySchema = z.object({
  enabled: z.boolean(),
  version: z.string().optional(),
  features: z.record(z.string(), z.boolean()),
  capabilities: z.array(z.string()),
  public: z.array(z.string()).optional(),
  status: z.record(z.string(), z.unknown()).nullable().optional(),
})

/** Wire format from `GET /api/v1/meta/capabilities` (snake_case). */
export const capabilityManifestSchema = z.object({
  schema_version: z.number().int(),
  server_version: z.string(),
  config_version: z.number().int(),
  issued_at: z.string(),
  expires_at: z.string(),
  modules: z.record(z.string(), moduleEntrySchema),
})

export type CapabilityManifestWire = z.infer<typeof capabilityManifestSchema>