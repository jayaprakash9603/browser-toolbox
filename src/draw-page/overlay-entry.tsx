import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'
import '@/i18n'
import '@/tools/design/draw/i18n'

import { ThemeApplicator } from '@/app/providers/ThemeApplicator'

import { PageDrawOverlay } from './PageDrawOverlay'

document.documentElement.classList.add('one-panel-page-draw')
if (new URLSearchParams(window.location.search).get('recording') === '1') {
  document.documentElement.classList.add('one-panel-page-draw-see-through', 'one-panel-page-draw-recording')
  document.documentElement.style.colorScheme = 'none'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeApplicator />
    <PageDrawOverlay />
  </StrictMode>,
)
