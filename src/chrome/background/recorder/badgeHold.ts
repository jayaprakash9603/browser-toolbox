/** Tiny shared flag so badge owners do not dynamic-import each other in the service worker. */
let holding = false

export function recorderOwnsActionBadge(): boolean {
  return holding
}

export function setRecorderOwnsActionBadge(value: boolean): void {
  holding = value
}
