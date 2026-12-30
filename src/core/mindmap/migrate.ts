import { makeIssue, type MindMapIssue } from './errors'
import { SCHEMA_VERSION } from './types'

/** A migrator upgrades a raw document from version N to N + 1. */
export type Migrator = (raw: Record<string, unknown>) => Record<string, unknown>

/** Keyed by the version a migrator upgrades FROM. Version 1 is current, so the table is empty. */
export type MigrationTable = Readonly<Record<number, Migrator>>

export const MIGRATIONS: MigrationTable = {}

export interface MigrationOutcome {
  raw: Record<string, unknown>
  /** Version the input was written in, when a migration ran. */
  migratedFrom: number | null
  issues: MindMapIssue[]
}

export function migrateRaw(
  raw: Record<string, unknown>,
  table: MigrationTable = MIGRATIONS,
  currentVersion: number = SCHEMA_VERSION,
): MigrationOutcome {
  const version = raw.schemaVersion
  if (version === undefined) {
    return {
      raw,
      migratedFrom: null,
      issues: [makeIssue('MISSING_REQUIRED', '/schemaVersion', 'schemaVersion is required')],
    }
  }
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return {
      raw,
      migratedFrom: null,
      issues: [
        makeIssue('INVALID_TYPE', '/schemaVersion', 'schemaVersion must be a positive integer'),
      ],
    }
  }
  if (version > currentVersion) {
    return {
      raw,
      migratedFrom: null,
      issues: [
        makeIssue(
          'UNSUPPORTED_VERSION',
          '/schemaVersion',
          `schemaVersion ${version} is newer than this app supports (${currentVersion})`,
          { hint: 'Update Browser Toolbox, or export the map from the newer version as JSON.' },
        ),
      ],
    }
  }
  if (version === currentVersion) return { raw, migratedFrom: null, issues: [] }

  let current = raw
  for (let from = version; from < currentVersion; from += 1) {
    const step = table[from]
    if (!step) {
      return {
        raw,
        migratedFrom: null,
        issues: [
          makeIssue(
            'UNSUPPORTED_VERSION',
            '/schemaVersion',
            `no migration from schemaVersion ${from}`,
          ),
        ],
      }
    }
    current = step(current)
  }
  return { raw: current, migratedFrom: version, issues: [] }
}
