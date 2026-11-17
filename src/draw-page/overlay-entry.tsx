import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'
import '@/i18n'
import '@/tools/design/draw/i18n'

import { ThemeApplicator } from '@/app/providers/ThemeApplicator'
import { postToPageDrawHost } from '@/tools/design/draw/pageDrawHost'

import { PageDrawOverlay } from './PageDrawOverlay'

const overlayParams = new URLSearchParams(window.location.search)
const overlaySeeThrough = overlayParams.get('recording') === '1' || overlayParams.get('seeThrough') === '1'
document.documentElement.classList.add('one-panel-page-draw')
if (overlaySeeThrough) {
  document.documentElement.classList.add('one-panel-page-draw-see-through')
  document.documentElement.style.colorScheme = 'none'
}
if (overlayParams.get('recording') === '1') {
  document.documentElement.classList.add('one-panel-page-draw-recording')
}
if (overlaySeeThrough) postToPageDrawHost('ready')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeApplicator />
    <PageDrawOverlay />
  </StrictMode>,
)
