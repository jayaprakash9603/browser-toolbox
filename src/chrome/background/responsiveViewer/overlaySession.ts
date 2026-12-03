const SESSION_KEY = 'simulatorOverlayByTab'

export type SimulatorOverlaySession = {
  previewUrl: string
  deviceId?: string
  mobileUa?: string
}

type SessionMap = Record<string, SimulatorOverlaySession>
let mutationQueue: Promise<void> = Promise.resolve()

async function readMap(): Promise<SessionMap> {
  const raw = (await chrome.storage.session.get(SESSION_KEY))[SESSION_KEY]
  return raw && typeof raw === 'object' ? (raw as SessionMap) : {}
}

async function writeMap(map: SessionMap): Promise<void> {
  if (Object.keys(map).length === 0) await chrome.storage.session.remove(SESSION_KEY)
  else await chrome.storage.session.set({ [SESSION_KEY]: map })
}

function updateMap(mutator: (map: SessionMap) => boolean | void): Promise<void> {
  const next = mutationQueue.then(async () => {
    const map = await readMap()
    if (mutator(map) === false) return
    await writeMap(map)
  })
  mutationQueue = next.catch(() => undefined)
  return next
}

export async function markOverlaySession(
  tabId: number,
  session: SimulatorOverlaySession,
): Promise<void> {
  await updateMap((map) => {
    map[String(tabId)] = session
    return true
  })
}

export async function clearOverlaySession(tabId: number): Promise<void> {
  await updateMap((map) => {
    if (!map[String(tabId)]) return false
    delete map[String(tabId)]
    return true
  })
}

export async function getOverlaySession(tabId: number): Promise<SimulatorOverlaySession | null> {
  await mutationQueue
  const map = await readMap()
  return map[String(tabId)] ?? null
}

export async function listOverlaySessions(): Promise<SimulatorOverlaySession[]> {
  await mutationQueue
  const map = await readMap()
  return Object.values(map)
}
