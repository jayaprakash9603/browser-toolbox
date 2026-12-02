import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/inter'
import './overlay-shell.css'
import './styles.css'

import { postToHost } from './bridge'
import { WebNotesOverlay } from './WebNotesOverlay'

/** A render error must never leave the page with a dead overlay; remount and ask the host for fresh state. */
class OverlayBoundary extends Component<object, { generation: number; failed: boolean }> {
  state = { generation: 0, failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(error: unknown): void {
    console.error('[WebNotes] overlay render failed', error)
    postToHost('hits', undefined, [])
    if (this.state.generation < 5) {
      this.setState((current) => ({ generation: current.generation + 1, failed: false }))
    }
  }

  render(): ReactNode {
    return this.state.failed ? null : <WebNotesOverlay key={this.state.generation} />
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OverlayBoundary />
  </StrictMode>,
)
