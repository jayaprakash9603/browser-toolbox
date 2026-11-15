import { COLLECTION_TEXT_CLASS, type BookmarkCollection } from '@/core/bookmarks'
import { cn } from '@/shared/utils/cn'

import { bookmarkDomain, formatBookmarkAge } from './service'

export function BookmarkMetaLine({
  url,
  folderPath,
  showFolder = true,
  collection,
  dateAdded,
}: {
  url: string
  folderPath?: string
  showFolder?: boolean
  collection?: BookmarkCollection
  dateAdded?: number
}) {
  const age = formatBookmarkAge(dateAdded)
  const folder = showFolder ? folderPath : undefined
  return (
    <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] leading-snug text-muted-foreground">
      <span className="min-w-0 truncate font-medium text-foreground/80">{bookmarkDomain(url)}</span>
      {folder ? (
        <>
          <span aria-hidden className="shrink-0 text-muted-foreground/50">
            ·
          </span>
          <span className="min-w-0 truncate">{folder}</span>
        </>
      ) : null}
      {collection ? (
        <>
          <span aria-hidden className="shrink-0 text-muted-foreground/50">
            ·
          </span>
          <span className={cn('shrink-0 font-medium', COLLECTION_TEXT_CLASS[collection.color])}>{collection.name}</span>
        </>
      ) : age ? (
        <>
          <span aria-hidden className="hidden shrink-0 text-muted-foreground/50 @[360px]:inline">
            ·
          </span>
          <span className="hidden shrink-0 @[360px]:inline">{age}</span>
        </>
      ) : null}
    </span>
  )
}
