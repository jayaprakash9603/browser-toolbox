/**
 * Keyboard overrides for the engine's keypress map. The engine spreads these over its built-in
 * handlers (vendor/mind-elixir/src/plugin/keypress.ts), so an entry here replaces the built-in one.
 *
 * Ctrl+K starts the engine's expand/collapse chord. The full-tab editor owns that job through its
 * toolbar, and a stray chord folds the whole map with no visible control. Ctrl+K also belongs to the
 * side-panel search and the command palette shortcut, so it must not be claimed here either. The
 * handler is replaced with a no-op so the chord (and its Ctrl+K+Ctrl+0 follow-up) never starts.
 */
export type KeyHandler = (event: KeyboardEvent) => void

export function buildKeypressOverrides(): Record<string, KeyHandler> {
  return {
    k: () => {
      // Intentionally empty. See the module comment.
    },
  }
}
