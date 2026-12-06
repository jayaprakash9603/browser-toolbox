import { useState } from 'react'
import { CopyIcon, ExternalLinkIcon, GlobeIcon, RotateCwIcon, ShieldAlertIcon } from 'lucide-react'

import type { PageMetadata } from '@/core/link-preview/metadata'
import { Button } from '@/shared/components/ui/button'

/**
 * Shown when the browser will not frame a site: the page's own title, description, image and
 * favicon, read from its HTML, with the reason it cannot be shown inside the card.
 */
export function MetadataView({
  page,
  reason,
  onOpen,
  onCopy,
  onShowAnyway,
  onRetry,
}: {
  page: PageMetadata
  reason: string
  onOpen: () => void
  onCopy: () => void
  onShowAnyway: () => void
  onRetry: () => void
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const [faviconFailed, setFaviconFailed] = useState(false)

  return (
    <div className="absolute inset-0 flex flex-col gap-4 overflow-auto overscroll-contain p-4">
      <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
        <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">This site does not allow previewing here.</p>
          <p className="text-xs opacity-80">
            Showing the page details instead. Blocked by {reason}.
          </p>
        </div>
      </div>

      {page.image && !imageFailed && (
        <img
          src={page.image}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="max-h-56 w-full rounded-xl object-cover"
        />
      )}

      <div className="flex min-w-0 flex-col gap-2">
        <div className="text-muted-foreground flex min-w-0 items-center gap-2 text-sm">
          {page.favicon && !faviconFailed ? (
            <img
              src={page.favicon}
              alt=""
              width={16}
              height={16}
              referrerPolicy="no-referrer"
              onError={() => setFaviconFailed(true)}
              className="size-4 shrink-0 rounded-sm"
            />
          ) : (
            <GlobeIcon className="size-4 shrink-0" />
          )}
          <span className="truncate font-medium">{page.siteName}</span>
        </div>
        <h2 className="text-foreground text-lg font-semibold break-words">{page.title}</h2>
        {page.description && (
          <p className="text-muted-foreground text-sm leading-relaxed break-words">
            {page.description}
          </p>
        )}
      </div>

      <dl className="bg-muted/60 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl p-3 font-mono text-xs">
        <dt className="text-muted-foreground">URL</dt>
        <dd className="min-w-0 truncate">{page.url}</dd>
        <dt className="text-muted-foreground">Domain</dt>
        <dd className="min-w-0 truncate">{page.domain}</dd>
      </dl>

      <div className="mt-auto flex flex-wrap gap-2">
        <Button size="sm" onClick={onOpen}>
          <ExternalLinkIcon /> Open in new tab
        </Button>
        <Button variant="outline" size="sm" onClick={onCopy}>
          <CopyIcon /> Copy link
        </Button>
        <Button variant="outline" size="sm" onClick={onShowAnyway}>
          <GlobeIcon /> Show page anyway
        </Button>
        <Button variant="ghost" size="sm" onClick={onRetry}>
          <RotateCwIcon /> Try again
        </Button>
      </div>
    </div>
  )
}
