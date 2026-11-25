export interface OutboxEntry {
  id: string
  idempotencyKey: string
  path: string
  method: string
  body: string
  createdAt: number
  attempts: number
}

const DB_NAME = 'browser-toolbox-backend-outbox'
const STORE = 'entries'
const DB_VERSION = 1

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('indexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onerror = () => reject(req.error ?? new Error('outbox open failed'))
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt')
        store.createIndex('idempotencyKey', 'idempotencyKey', { unique: true })
      }
    }
    req.onsuccess = () => resolve(req.result)
  })
}

function run<T>(task: (db: IDBDatabase) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        const req = task(db)
        req.onsuccess = () => resolve(req.result as T)
        req.onerror = () => reject(req.error ?? new Error('outbox transaction failed'))
        tx.oncomplete = () => db.close()
        tx.onerror = () => reject(tx.error ?? new Error('outbox transaction failed'))
      }),
  )
}

export async function enqueueOutbox(
  entry: Omit<OutboxEntry, 'id' | 'createdAt' | 'attempts'> & { id?: string },
): Promise<OutboxEntry> {
  const stored: OutboxEntry = {
    id: entry.id ?? crypto.randomUUID(),
    idempotencyKey: entry.idempotencyKey,
    path: entry.path,
    method: entry.method,
    body: entry.body,
    createdAt: Date.now(),
    attempts: 0,
  }
  await run((db) => db.transaction(STORE, 'readwrite').objectStore(STORE).put(stored))
  return stored
}

export async function listOutbox(): Promise<OutboxEntry[]> {
  return run((db) => db.transaction(STORE, 'readonly').objectStore(STORE).getAll())
}

export async function countOutbox(): Promise<number> {
  const items = await listOutbox().catch(() => [] as OutboxEntry[])
  return items.length
}

export async function removeOutbox(id: string): Promise<void> {
  await run((db) => db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id))
}

export async function bumpOutboxAttempt(id: string): Promise<void> {
  const items = await listOutbox()
  const item = items.find((entry) => entry.id === id)
  if (!item) return
  const next = { ...item, attempts: item.attempts + 1 }
  await run((db) => db.transaction(STORE, 'readwrite').objectStore(STORE).put(next))
}

export async function clearOutbox(): Promise<void> {
  await run((db) => db.transaction(STORE, 'readwrite').objectStore(STORE).clear())
}