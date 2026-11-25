import { globalKeyFor, type MemoryField } from '@/core/form-memory/model'

export const AUTOFILL_SYNC_STORAGE_KEY = 'tbx.jobAssistant.autofillSync'

export type AutofillSyncEntry = {
  value: string
  syncedAt: number
}

export type AutofillSyncLedger = Record<string, AutofillSyncEntry>

export function ledgerKeyForField(field: Pick<MemoryField, 'kind' | 'auto' | 'name' | 'label'>): string {
  return globalKeyFor(field)
}

/** Records a synced global value; callers skip keys the user already edited in Form Autofill. */
export function withSyncedEntry(
  ledger: AutofillSyncLedger,
  globalKey: string,
  value: string,
  syncedAt: number,
): AutofillSyncLedger {
  if (!globalKey || !value.trim()) return ledger
  return { ...ledger, [globalKey]: { value, syncedAt } }
}