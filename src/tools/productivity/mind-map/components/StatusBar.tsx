import { useTranslation } from 'react-i18next'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error' | 'conflict'

export function StatusBar({ state, topicCount }: { state: SaveState; topicCount: number }) {
  const { t } = useTranslation()
  const label = t(`mindmap.status.${state}`)
  return (
    <footer className="flex items-center justify-between gap-3 border-t px-3 py-1 text-xs text-muted-foreground">
      <span role="status" aria-live="polite" data-save-state={state}>
        {label}
      </span>
      <span>{t('mindmap.status.topics', { count: topicCount })}</span>
    </footer>
  )
}
