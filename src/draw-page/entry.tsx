import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'
import '@/i18n'
import '@/tools/design/draw/i18n'

import { DrawPage } from './DrawPage'

const params = new URLSearchParams(window.location.search)
const drawingId = params.get('id')
const openLibrary = params.get('openLibrary') === '1'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DrawPage drawingId={drawingId} openLibrary={openLibrary} />
  </StrictMode>,
)
