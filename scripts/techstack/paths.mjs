import path from 'node:path'

const DEFAULT_REFERENCE =
  process.env.WAPPALYZER_EXT_PATH ??
  path.join(
    process.env.LOCALAPPDATA ?? '',
    'Google/Chrome/User Data/Profile 6/Extensions/gppongmhjkpfnbhagpmjfkannfbllamg/6.12.15_0',
  )

export function referenceRoot() {
  return DEFAULT_REFERENCE
}

export const REPO_ROOT = path.resolve(import.meta.dirname, '../..')

export const CATALOG_DIR = path.join(REPO_ROOT, 'src/core/engines/techStack/catalog')

export const INVENTORY_PATH = path.join(CATALOG_DIR, 'inventory.json')

export const SHARDS_DIR = path.join(CATALOG_DIR, 'shards')

export const FIXTURES_DIR = path.join(REPO_ROOT, 'tests/fixtures/techStack/shards')