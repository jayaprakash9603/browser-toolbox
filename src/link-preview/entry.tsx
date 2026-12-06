import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/inter'
import './card.css'

import { LinkPreviewCard } from './LinkPreviewCard'
import { LinkPreviewStrip } from './StripPage'

/** One page serves both parts: the card, and the slim side strip placed beside it (`?part=strip`). */
const part = new URLSearchParams(window.location.search).get('part')

createRoot(document.getElementById('root')!).render(
  <StrictMode>{part === 'strip' ? <LinkPreviewStrip /> : <LinkPreviewCard />}</StrictMode>,
)
