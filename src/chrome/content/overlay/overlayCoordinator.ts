type OverlayOwner = {
  id: string
  dispose: () => void
}

let activeOwner: OverlayOwner | null = null

/**
 * Keeps mutually exclusive page pickers from retaining competing capture-phase
 * listeners. Render-only overlays do not need to register here.
 */
export function claimOverlayOwner(id: string, dispose: () => void): void {
  if (activeOwner?.id === id) return
  activeOwner?.dispose()
  activeOwner = { id, dispose }
}

export function releaseOverlayOwner(id: string): void {
  if (activeOwner?.id === id) activeOwner = null
}

export function activeOverlayOwner(): string | null {
  return activeOwner?.id ?? null
}

export function resetOverlayOwnerForTests(): void {
  activeOwner = null
}
