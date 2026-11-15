/**
 * Types for toolbox files that import `@msim`. Runtime still bundles overlay/vendor via Vite.
 * Vendor source is typechecked in tsconfig.msim.json so app `@/` stays `src/`.
 */

declare module '@msim/background/bridge' {
  export function allowedCaller(sender: chrome.runtime.MessageSender): Promise<boolean>
  export type BridgeDispatch = { handled: true; response?: unknown } | { handled: false }
  export function handleWorkerMessage(
    raw: unknown,
    sender: chrome.runtime.MessageSender,
  ): Promise<BridgeDispatch>
}

declare module '@msim/shared/inline' {
  export function hostAllowed(host: string, hosts: readonly string[]): boolean
}

declare module '@msim/shared/messages' {
  export type FullTabMessage = { __msimFull: 'open'; consented: true }
  export function readRequest(raw: unknown): {
    type: string
    url?: string
    tabId?: number
  } | null
}

declare module '@msim/storage/simulator-store' {
  export function readSettings(): Promise<{
    inline: { enabled: boolean; hosts: string[] }
  }>
  export function saveSettings(settings: {
    inline: { enabled: boolean; hosts: string[] }
  }): Promise<void>
}

declare module '@msim/offscreen/main'
