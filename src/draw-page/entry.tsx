import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'
import '@/i18n'
import '@/tools/design/draw/i18n'

import { DrawPage } from './DrawPage'

const drawingId = new URLSearchParams(window.location.search).get('id')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DrawPage drawingId={drawingId} />
  </StrictMode>,
)
