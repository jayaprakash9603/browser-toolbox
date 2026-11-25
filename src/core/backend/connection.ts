import type { BackendConnectionStatus } from '@/core/registry/availability'

export interface ConnectionReducerState {
  status: BackendConnectionStatus
  /** Whether we have reached a connected state at least once since configure. */
  wasConnected: boolean
}

export const INITIAL_CONNECTION_STATE: ConnectionReducerState = Object.freeze({
  status: 'unconfigured',
  wasConnected: false,
})

export type ConnectionEvent =
  | { type: 'CONFIGURE' }
  | { type: 'CLEAR' }
  | { type: 'RETRY' }
  | { type: 'CHECK_OK'; sessionValid: boolean }
  | { type: 'CHECK_FAILED' }
  | { type: 'SESSION_VALID' }
  | { type: 'SESSION_ENDED' }
  | { type: 'MANIFEST_EXPIRED' }

function connected(status: BackendConnectionStatus): boolean {
  return status === 'connected_unauthenticated' || status === 'authenticated'
}

/** Pure reducer for transport + session state published to the UI and registry. */
export function reduceConnection(
  state: ConnectionReducerState,
  event: ConnectionEvent,
): ConnectionReducerState {
  switch (event.type) {
    case 'CONFIGURE':
    case 'RETRY':
      return { ...state, status: 'connecting' }
    case 'CLEAR':
      return INITIAL_CONNECTION_STATE
    case 'CHECK_OK': {
      const status: BackendConnectionStatus = event.sessionValid
        ? 'authenticated'
        : 'connected_unauthenticated'
      return { status, wasConnected: true }
    }
    case 'CHECK_FAILED':
    case 'MANIFEST_EXPIRED':
      return { status: 'degraded', wasConnected: state.wasConnected || connected(state.status) }
    case 'SESSION_VALID':
      if (state.status === 'connected_unauthenticated' || state.status === 'authenticated') {
        return { status: 'authenticated', wasConnected: true }
      }
      return state
    case 'SESSION_ENDED':
      if (state.status === 'authenticated') {
        return { status: 'connected_unauthenticated', wasConnected: true }
      }
      return state
    default:
      return state
  }
}