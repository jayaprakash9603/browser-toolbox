import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'

const TOUR_DISMISSED_KEY = 'mindmap.tourDismissed'

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(TOUR_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

/** Optional first-run hint. Dismissing it is remembered on this device; it never blocks editing. */
export function TourCard() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(() => !readDismissed())
  if (!open) return null

  const dismiss = () => {
    try {
      window.localStorage.setItem(TOUR_DISMISSED_KEY, '1')
    } catch {
      // Storage can be unavailable; the card simply shows again next time.
    }
    setOpen(false)
  }

  return (
    <section
      aria-label={t('mindmap.tour.title')}
      className="absolute bottom-3 left-3 z-10 max-w-xs rounded-md border bg-background p-3 text-sm shadow-md"
    >
      <h2 className="mb-1 font-semibold">{t('mindmap.tour.title')}</h2>
      <ul className="mb-2 list-disc space-y-0.5 pl-4 text-muted-foreground">
        <li>{t('mindmap.tour.select')}</li>
        <li>{t('mindmap.tour.add')}</li>
        <li>{t('mindmap.tour.find')}</li>
        <li>{t('mindmap.tour.present')}</li>
      </ul>
      <Button type="button" size="sm" onClick={dismiss}>
        {t('mindmap.tour.dismiss')}
      </Button>
    </section>
  )
}
