import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_IDS, iconEmoji } from '@/core/mindmap/icons'
import { isSafeLinkUrl } from '@/core/mindmap/safety'
import type { TaskRollup } from '@/core/mindmap/tasks'
import type { MindMapTaskStatus } from '@/core/mindmap/types'
import type { TopicMeta } from '@/mindmap-host/adapter'
import type { TopicPatch } from '@/mindmap-host/topicPatch'
import { Button } from '@/shared/components/ui/button'
import { Textarea } from '@/shared/components/ui/textarea'

import { MarkdownPreview } from './MarkdownPreview'

export interface TopicPanelModel {
  id: string
  text: string
  note: string
  meta: TopicMeta
  rollup: TaskRollup
  imageUrl: string | null
}

const STATUSES: readonly (MindMapTaskStatus | 'none')[] = [
  'none',
  'todo',
  'doing',
  'done',
  'blocked',
]
const MAX_IMAGE_BYTES = 1024 * 1024
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_TAGS = 10
const MAX_TAG_LENGTH = 32

function parseTags(input: string): string[] {
  return input
    .split(',')
    .map((tag) => tag.trim().slice(0, MAX_TAG_LENGTH))
    .filter((tag) => tag.length > 0)
    .slice(0, MAX_TAGS)
}

/**
 * Side panel for the selected topic. Each field saves on change through `onPatch`. Keyed by topic id
 * by the caller, so drafts never carry over to another topic.
 */
export function TopicPanel({
  topic,
  disabled,
  onPatch,
  onImage,
  onClearImage,
}: {
  topic: TopicPanelModel
  disabled: boolean
  onPatch: (patch: TopicPatch) => void
  onImage: (file: File) => void
  onClearImage: () => void
}) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState(false)
  const [linkDraft, setLinkDraft] = useState(() =>
    'url' in (topic.meta.link ?? {}) ? (topic.meta.link as { url: string }).url : '',
  )
  const [linkError, setLinkError] = useState<string | null>(null)
  const [tagDraft, setTagDraft] = useState(() => (topic.meta.tags ?? []).join(', '))
  const [imageError, setImageError] = useState<string | null>(null)
  const status: MindMapTaskStatus | 'none' = topic.meta.task?.status ?? 'none'
  const icons = topic.meta.icons ?? []
  const { rollup } = topic

  const commitLink = () => {
    const value = linkDraft.trim()
    if (value === '') {
      setLinkError(null)
      onPatch({ meta: { link: undefined } })
      return
    }
    if (!isSafeLinkUrl(value)) {
      setLinkError(t('mindmap.panel.linkInvalid'))
      return
    }
    setLinkError(null)
    onPatch({ meta: { link: { url: value } } })
  }

  const toggleIcon = (id: string) => {
    const next = icons.includes(id) ? icons.filter((item) => item !== id) : [...icons, id]
    onPatch({ meta: { icons: next.length > 0 ? next : undefined } })
  }

  const setStatus = (value: MindMapTaskStatus | 'none') => {
    onPatch({
      meta: { task: value === 'none' ? undefined : { status: value, due: topic.meta.task?.due } },
    })
  }

  const handleImageFile = (file: File | undefined) => {
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) {
      setImageError(t('mindmap.panel.imageType'))
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError(t('mindmap.panel.imageSize'))
      return
    }
    setImageError(null)
    onImage(file)
  }

  return (
    <section aria-label={t('mindmap.panel.title')} className="space-y-4 p-3 text-sm">
      <h2 className="truncate font-semibold" title={topic.text}>
        {topic.text}
      </h2>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label htmlFor="mindmap-notes" className="font-medium">
            {t('mindmap.panel.notes')}
          </label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPreview((value) => !value)}
          >
            {preview ? t('mindmap.panel.edit') : t('mindmap.panel.preview')}
          </Button>
        </div>
        {preview ? (
          <div className="min-h-20 rounded-md border p-2">
            <MarkdownPreview source={topic.note} />
          </div>
        ) : (
          <Textarea
            id="mindmap-notes"
            className="min-h-24 font-mono text-xs"
            disabled={disabled}
            defaultValue={topic.note}
            placeholder={t('mindmap.panel.notesPlaceholder')}
            onBlur={(event) => {
              if (event.target.value !== topic.note) onPatch({ note: event.target.value })
            }}
          />
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="mindmap-task" className="font-medium">
          {t('mindmap.panel.task')}
        </label>
        <div className="flex gap-2">
          <select
            id="mindmap-task"
            className="h-8 flex-1 rounded-md border bg-background px-2"
            value={status}
            disabled={disabled}
            onChange={(event) => setStatus(event.target.value as MindMapTaskStatus | 'none')}
          >
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {t(`mindmap.panel.status.${item}`)}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label={t('mindmap.panel.due')}
            className="h-8 rounded-md border bg-background px-2"
            value={topic.meta.task?.due ?? ''}
            disabled={disabled || status === 'none'}
            onChange={(event) =>
              onPatch({
                meta: {
                  task: topic.meta.task
                    ? { ...topic.meta.task, due: event.target.value || undefined }
                    : undefined,
                },
              })
            }
          />
        </div>
        {rollup.total > 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('mindmap.panel.rollup', {
              done: rollup.done,
              total: rollup.total,
              percent: Math.round(rollup.progress * 100),
            })}
          </p>
        ) : null}
      </div>

      <div className="space-y-1">
        <span className="font-medium">{t('mindmap.panel.icons')}</span>
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('mindmap.panel.icons')}>
          {ICON_IDS.map((id) => (
            <Button
              key={id}
              type="button"
              variant={icons.includes(id) ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={icons.includes(id)}
              aria-label={id}
              disabled={disabled}
              onClick={() => toggleIcon(id)}
            >
              {iconEmoji(id)}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="mindmap-tags" className="font-medium">
          {t('mindmap.panel.tags')}
        </label>
        <input
          id="mindmap-tags"
          className="h-8 w-full rounded-md border bg-background px-2"
          value={tagDraft}
          disabled={disabled}
          placeholder={t('mindmap.panel.tagsPlaceholder')}
          onChange={(event) => setTagDraft(event.target.value)}
          onBlur={() => {
            const tags = parseTags(tagDraft)
            onPatch({ meta: { tags: tags.length > 0 ? tags : undefined } })
            setTagDraft(tags.join(', '))
          }}
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="mindmap-link" className="font-medium">
          {t('mindmap.panel.link')}
        </label>
        <input
          id="mindmap-link"
          type="url"
          className="h-8 w-full rounded-md border bg-background px-2"
          value={linkDraft}
          disabled={disabled}
          placeholder="https://"
          aria-invalid={linkError !== null}
          onChange={(event) => setLinkDraft(event.target.value)}
          onBlur={commitLink}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitLink()
          }}
        />
        {linkError ? (
          <p role="alert" className="text-xs text-destructive">
            {linkError}
          </p>
        ) : null}
      </div>

      <div className="space-y-1">
        <label htmlFor="mindmap-fill" className="font-medium">
          {t('mindmap.panel.fill')}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="mindmap-fill"
            type="color"
            className="h-8 w-12 rounded border"
            value={topic.meta.style?.fill ?? '#ffffff'}
            disabled={disabled}
            onChange={(event) =>
              onPatch({ meta: { style: { ...topic.meta.style, fill: event.target.value } } })
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || !topic.meta.style?.fill}
            onClick={() =>
              onPatch({
                meta: {
                  style: topic.meta.style?.color ? { color: topic.meta.style.color } : undefined,
                },
              })
            }
          >
            {t('mindmap.panel.resetStyle')}
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        <span className="font-medium">{t('mindmap.panel.image')}</span>
        {topic.imageUrl ? (
          <img src={topic.imageUrl} alt="" className="max-h-32 rounded border object-contain" />
        ) : null}
        <div className="flex gap-2">
          <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-1">
            {t('mindmap.panel.chooseImage')}
            <input
              type="file"
              accept={IMAGE_TYPES.join(',')}
              className="sr-only"
              disabled={disabled}
              onChange={(event) => handleImageFile(event.target.files?.[0])}
            />
          </label>
          {topic.meta.image ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onClearImage}
            >
              {t('mindmap.panel.removeImage')}
            </Button>
          ) : null}
        </div>
        {imageError ? (
          <p role="alert" className="text-xs text-destructive">
            {imageError}
          </p>
        ) : null}
      </div>
    </section>
  )
}
