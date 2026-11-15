import { useTranslation } from 'react-i18next'

import type { BookmarkDisplayMode } from '@/core/bookmarks'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { cn } from '@/shared/utils/cn'

import { FolderSelect } from './FolderSelect'
import { ViewToolbar } from './ViewToolbar'
import type { BookmarkFolder, BookmarkSort, BookmarkView } from './service'

const COMPACT_TRIGGER = 'h-7 w-auto max-w-[9.75rem] bg-card px-2 text-[11px] font-medium shadow-none'

interface BookmarkFiltersProps {
  folders: readonly BookmarkFolder[]
  folderId: string
  onFolderChange: (id: string) => void
  domains: readonly { domain: string; count: number }[]
  domain: string
  onDomainChange: (domain: string) => void
  view: BookmarkView
  onViewChange: (view: BookmarkView) => void
  duplicateCount: number
  sort: BookmarkSort
  onSortChange: (sort: BookmarkSort) => void
  canSortManually: boolean
  mode: BookmarkDisplayMode
  onMode: (mode: BookmarkDisplayMode) => void
  showFolderFilters?: boolean
}

export function BookmarkFilters({
  folders,
  folderId,
  onFolderChange,
  domains,
  domain,
  onDomainChange,
  view,
  onViewChange,
  duplicateCount,
  sort,
  onSortChange,
  canSortManually,
  mode,
  onMode,
  showFolderFilters = true,
}: BookmarkFiltersProps) {
  const { t } = useTranslation()

  return (
    <section
      className="-mx-[var(--density-page-pad)] flex items-center justify-between gap-2 border-t bg-muted/40 px-[var(--density-page-pad)] py-2"
      aria-label={t('bookmarks.controlBar')}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {showFolderFilters && (
          <>
            <FolderSelect
              folders={folders}
              value={folderId}
              onValueChange={onFolderChange}
              allLabel={t('bookmarks.allBookmarks')}
              ariaLabel={t('bookmarks.filter.folder')}
              className={COMPACT_TRIGGER}
            />
            <Select value={domain} onValueChange={onDomainChange}>
              <SelectTrigger aria-label={t('bookmarks.filter.site')} className={COMPACT_TRIGGER}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('bookmarks.allSites')}</SelectItem>
                {domains.map((item) => (
                  <SelectItem key={item.domain} value={item.domain}>
                    {item.domain} ({item.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={view} onValueChange={(value) => onViewChange(value as BookmarkView)}>
              <SelectTrigger
                aria-label={t('bookmarks.filter.show')}
                className={cn(COMPACT_TRIGGER, 'hidden @[420px]:flex')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('bookmarks.view.all')}</SelectItem>
                <SelectItem value="recent">{t('bookmarks.view.recent30d')}</SelectItem>
                <SelectItem value="duplicates" disabled={duplicateCount === 0}>
                  {t('bookmarks.view.duplicates', { count: duplicateCount })}
                </SelectItem>
              </SelectContent>
            </Select>
          </>
        )}
      </div>
      <ViewToolbar
        mode={mode}
        onMode={onMode}
        sort={sort}
        onSort={onSortChange}
        canSortManually={canSortManually}
      />
    </section>
  )
}
