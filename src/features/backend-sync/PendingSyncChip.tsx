import { useBackend } from '@/features/backend/hooks'

export function PendingSyncChip() {
  const { state } = useBackend()
  if (!state.pendingOutbox) return null
  return (
    <span className="rounded-full border bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
      {state.pendingOutbox} change{state.pendingOutbox === 1 ? '' : 's'} pending sync
    </span>
  )
}