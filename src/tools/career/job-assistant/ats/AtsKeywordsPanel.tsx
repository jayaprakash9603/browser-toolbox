import { useState } from 'react'

import { Button } from '@/shared/components/ui/button'

/** In-page ATS keyword review (overlay port wiring comes from the service worker). */
export function AtsKeywordsPanel() {
  const [keywords, setKeywords] = useState<string[]>([])

  return (
    <div className="rounded-lg border bg-card p-3 text-sm">
      <p className="font-medium">ATS keywords</p>
      <p className="text-xs text-muted-foreground">
        Select text on a job posting, then use the context menu to stream grounded keywords here.
      </p>
      <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => setKeywords([])}>
        Clear
      </Button>
      {keywords.length > 0 ? (
        <ul className="mt-2 list-disc pl-4 text-xs">
          {keywords.map((word) => (
            <li key={word}>{word}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}