export type PageInfo = {
  limit: number
  next_cursor?: string | null
  has_more?: boolean
}

export type Page<T> = {
  data: T[]
  page: PageInfo
}

export type AdminUser = {
  id: string
  email: string
  display_name: string | null
  status: string
  roles: string[]
  verified: boolean
  must_change_password: boolean
  created_at: string | null
  last_login_at: string | null
  locked_until: string | null
  avatar_url: string | null
  avatar_uploaded: boolean
}

export type Overview = {
  server_version: string
  config_version: number
  modules_active: number
  modules_installed: number
  users: Record<string, number>
  platform: Record<string, number>
}

export type Health = {
  status: string
  database: string
  platform: Record<string, number>
  modules: Record<string, { status?: string; detail?: string | null }>
}

export type FeatureOut = {
  name: string
  key: string
  description: string
  default: boolean
  public: boolean
  effective: boolean | null
}

export type ModuleOut = {
  id: string
  key: string
  name: string
  version: string
  description: string
  core: boolean
  active: boolean
  requires: string[]
  optional: string[]
  dependents: string[]
  api_prefixes: string[]
  features: FeatureOut[]
  health: string
  health_detail: string | null
}

export type FlagDefinition = {
  key: string
  module: string
  description: string
  default: boolean
  public: boolean
}

export type FlagOverride = {
  key: string
  scope: string
  user_id: string | null
  enabled: boolean
  note: string | null
  updated_by: string | null
  updated_at: string
}

export type FlagsOut = {
  definitions: FlagDefinition[]
  overrides: FlagOverride[]
}

export type DescriptorOut = {
  key: string
  owner: string
  schema: Record<string, unknown>
  default: unknown
  description: string
  reload_mode: string
  read_only: boolean
  overridden: boolean
  value: unknown
}

export type RuntimeConfigOut = {
  version: number
  settings: DescriptorOut[]
}

export type RevisionOut = {
  version: number
  changed_keys: string[]
  actor_id: string | null
  reason: string | null
  created_at: string
  overrides: Record<string, unknown>
}

export type ValidationOut = {
  valid: boolean
  problems: string[]
  diff: { key?: string; from?: unknown; to?: unknown }[]
}

export type AuditOut = {
  id: string
  action: string
  actor_id: string | null
  actor_type: string
  target_type: string | null
  target_id: string | null
  outcome: string
  changed_keys: string[]
  metadata: Record<string, unknown>
  request_id: string | null
  created_at: string
}

export type PermissionOut = {
  name: string
  owner: string
  description: string
  roles: string[]
}
