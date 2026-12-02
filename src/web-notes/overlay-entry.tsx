import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/inter'

import { WebNotesOverlay } from './WebNotesOverlay'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WebNotesOverlay />
  </StrictMode>,
)
