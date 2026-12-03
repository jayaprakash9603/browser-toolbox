export type WebNotesWindow = Window & {
  __TBX_WEB_NOTES_BOOTED__?: boolean
  __TBX_WEB_NOTES_MSG_BOUND__?: boolean
  __TBX_WEB_NOTES_CONTEXT_POINTER__?: { x: number; y: number }
}

export function hasWebNotesMessageOwner(target: Window): boolean {
  return Boolean((target as WebNotesWindow).__TBX_WEB_NOTES_MSG_BOUND__)
}

export function claimWebNotesMessageOwner(target: Window): boolean {
  const windowState = target as WebNotesWindow
  if (windowState.__TBX_WEB_NOTES_MSG_BOUND__) return false
  windowState.__TBX_WEB_NOTES_MSG_BOUND__ = true
  return true
}

export function setWebNotesContextPointer(target: Window, x: number, y: number): void {
  ;(target as WebNotesWindow).__TBX_WEB_NOTES_CONTEXT_POINTER__ = { x, y }
}

export function getWebNotesContextPointer(target: Window): { x: number; y: number } | undefined {
  return (target as WebNotesWindow).__TBX_WEB_NOTES_CONTEXT_POINTER__
}
