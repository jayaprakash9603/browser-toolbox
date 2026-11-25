import { listOutbox, removeOutbox } from '@/core/backend/outbox'
import { sendMessage } from '@/core/messaging'

export async function replayOutboxWhenConnected(): Promise<number> {
  const entries = await listOutbox()
  let replayed = 0
  for (const entry of entries) {
    try {
      await sendMessage({
        type: 'BACKEND_REQUEST',
        path: entry.path,
        method: entry.method as 'GET',
        body: entry.body,
        idempotencyKey: entry.idempotencyKey,
      })
      await removeOutbox(entry.id)
      replayed += 1
    } catch {
      break
    }
  }
  return replayed
}