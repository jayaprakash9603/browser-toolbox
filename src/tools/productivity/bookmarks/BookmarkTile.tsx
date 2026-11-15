import { domainHashHue } from '@/core/bookmarks'
import { cn } from '@/shared/utils/cn'

import { BookmarkFavicon } from './BookmarkFavicon'
import { bookmarkDomain } from './service'

const TILE_TONES = [
  'bg-amber-50 border-amber-200/80 dark:bg-amber-500/10 dark:border-amber-500/25',
  'bg-sky-50 border-sky-200/80 dark:bg-sky-500/10 dark:border-sky-500/25',
  'bg-emerald-50 border-emerald-200/80 dark:bg-emerald-500/10 dark:border-emerald-500/25',
  'bg-violet-50 border-violet-200/80 dark:bg-violet-500/10 dark:border-violet-500/25',
  'bg-rose-50 border-rose-200/80 dark:bg-rose-500/10 dark:border-rose-500/25',
  'bg-orange-50 border-orange-200/80 dark:bg-orange-500/10 dark:border-orange-500/25',
  'bg-slate-100 border-slate-200/90 dark:bg-slate-800 dark:border-slate-700',
  'bg-teal-50 border-teal-200/80 dark:bg-teal-500/10 dark:border-teal-500/25',
] as const

export function BookmarkTile({ url, className }: { url: string; className?: string }) {
  const domain = bookmarkDomain(url)
  const tone = TILE_TONES[domainHashHue(domain) % TILE_TONES.length]
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-lg border',
        tone,
        className,
      )}
    >
      <BookmarkFavicon url={url} />
    </span>
  )
}
