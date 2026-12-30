import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'
import '@/i18n'
import '@/tools/productivity/mind-map/i18n'

import { MindMapPage } from './MindMapPage'

const params = new URLSearchParams(window.location.search)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MindMapPage initialId={params.get('id')} />
  </StrictMode>,
)
