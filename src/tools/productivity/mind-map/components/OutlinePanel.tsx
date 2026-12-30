import { useTranslation } from 'react-i18next'

import type { OutlineItem } from '@/core/mindmap/find'

/**
 * Keyboard-navigable topic list. Items are real buttons, so Tab and Enter work and the screen
 * reader hears the depth through the list nesting label.
 */
export function OutlinePanel({
  items,
  selectedId,
  onSelect,
}: {
  items: readonly OutlineItem[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('mindmap.outline.title')} className="h-full overflow-auto p-2 text-sm">
      <h2 className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('mindmap.outline.title')}
      </h2>
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-current={item.id === selectedId ? 'true' : undefined}
              className={`w-full truncate rounded px-1 py-0.5 text-left hover:bg-muted ${item.id === selectedId ? 'bg-muted font-medium' : ''}`}
              style={{ paddingLeft: `${item.depth * 12 + 4}px` }}
              title={item.text}
              onClick={() => onSelect(item.id)}
            >
              {item.text || t('mindmap.outline.untitled')}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
