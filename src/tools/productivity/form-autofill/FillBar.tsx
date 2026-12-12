import { useTranslation } from 'react-i18next'
import {
  BookmarkCheckIcon,
  BrushCleaningIcon,
  CircleSlashIcon,
  FrameIcon,
  InboxIcon,
  KeyRoundIcon,
  Loader2Icon,
  SparklesIcon,
  WandSparklesIcon,
} from 'lucide-react'

import type { FormActionResult } from '@/core/form-memory/model'
import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/utils/cn'

export type FillBarAction = 'fill' | 'clear'

interface FillBarProps {
  info: FormActionResult | null
  /** Saved profile answers the SDK can put into this page. */
  profileCount: number
  busy: FillBarAction | 'access' | null
  shortcut: Record<FillBarAction, string>
  onAction: (action: FillBarAction) => void
  /** Asks for site access to these origins. */
  onAllowAccess: (origins: string[]) => void
  onOpenReview: () => void
}

function urlPart(url: string | undefined, part: 'host' | 'origin'): string {
  try {
    return url ? new URL(url)[part] : ''
  } catch {
    return ''
  }
}

function ValueList({
  values,
  label,
}: {
  values: NonNullable<FormActionResult['planned']>
  label: string
}) {
  return (
    <section aria-label={label} className="mb-2">
      <p className="mb-1 text-xs font-medium text-foreground">{label}</p>
      <ul className="scrollbar-styled max-h-36 divide-y overflow-y-auto rounded-md border bg-muted/40 text-xs">
        {values.map((item, index) => (
          <li
            key={`${item.label}-${index}`}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2 px-2 py-1.5"
          >
            <span className="truncate text-muted-foreground" title={item.label}>
              {item.label}
            </span>
            <span
              className="truncate font-medium tabular-nums"
              title={item.secret ? undefined : item.value}
            >
              {item.value}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * The fill and clear actions sit at the end of the panel. Fill is available while the page has
 * values waiting for it and nothing has been filled yet; Clear is available once a fill has put
 * values on the page, or whenever the page holds values. Both follow the page state, not the
 * panel, so they stay correct after the panel closes and reopens.
 */
export function FillBar({
  info,
  profileCount,
  busy,
  shortcut,
  onAction,
  onAllowAccess,
  onOpenReview,
}: FillBarProps) {
  const { t } = useTranslation()
  const reason = info?.reason
  const unavailable =
    !info || reason === 'no-tab' || reason === 'restricted' || reason === 'unavailable'
  const needsAccess = reason === 'no-access'
  const host = urlPart(info?.url, 'host')
  const frameAccess = info?.frameAccess ?? []
  const topOrigin = urlPart(info?.url, 'origin')
  const planned = info?.planned ?? []
  const savedValues = info?.savedValues ?? []
  const applied = info?.applied ?? 0
  const populated = info?.populated ?? 0
  const showPlanned = applied === 0 && planned.length > 0
  const visibleValues = showPlanned ? planned : savedValues
  const visibleValuesLabel = showPlanned
    ? t('formMemory.bar.planned', { count: planned.length })
    : t('formMemory.bar.saved', { count: savedValues.length })

  const savedForPage = info?.saved ?? 0
  const canFill =
    !unavailable &&
    busy == null &&
    applied === 0 &&
    (planned.length > 0 || savedForPage > 0 || profileCount > 0)
  const canClear = !unavailable && busy == null && (applied > 0 || populated > 0)

  const status = (() => {
    if (!info) return { icon: Loader2Icon, text: t('formMemory.bar.checking'), spin: true }
    if (reason === 'no-tab' || reason === 'restricted')
      return { icon: CircleSlashIcon, text: t('formMemory.bar.restricted') }
    if (reason === 'unavailable')
      return { icon: CircleSlashIcon, text: t('formMemory.bar.unavailable') }
    if (needsAccess) return { icon: KeyRoundIcon, text: t('formMemory.bar.needsAccess', { host }) }
    if (reason === 'blocked')
      return { icon: CircleSlashIcon, text: t('formMemory.bar.blocked', { host }) }
    if (applied > 0) {
      return {
        icon: BookmarkCheckIcon,
        text: t('formMemory.bar.appliedNote', { count: applied }),
        tone: 'text-emerald-700 dark:text-emerald-300',
      }
    }
    if (info.saved > 0) {
      return {
        icon: BookmarkCheckIcon,
        text: t('formMemory.bar.saved', { count: info.saved }),
        tone: 'text-emerald-700 dark:text-emerald-300',
      }
    }
    if (profileCount > 0)
      return { icon: SparklesIcon, text: t('formMemory.bar.profile', { count: profileCount }) }
    return {
      icon: SparklesIcon,
      text: info.learn ? t('formMemory.bar.learning') : t('formMemory.bar.learningOff'),
    }
  })()
  const StatusIcon = status.icon
  const pendingReview = info?.ok && reason !== 'blocked' ? info.review : 0

  return (
    <div className="shrink-0 border-t bg-card px-3 pt-2 pb-3 shadow-[0_-6px_16px_-12px_rgb(0_0_0/0.35)]">
      <p
        className={cn(
          'mb-2 flex min-h-4 items-center gap-1.5 text-xs leading-4 text-muted-foreground',
          status.tone,
        )}
        aria-live="polite"
      >
        <StatusIcon
          className={cn('size-3.5 shrink-0', status.spin && 'motion-safe:animate-spin')}
          aria-hidden
        />
        <span className="min-w-0 truncate">{status.text}</span>
      </p>
      {pendingReview > 0 && (
        <button
          type="button"
          onClick={onOpenReview}
          className="mb-2 flex min-h-8 w-full cursor-pointer items-center gap-1.5 rounded-md bg-amber-500/10 px-2 text-left text-xs font-medium text-amber-800 outline-none transition-colors hover:bg-amber-500/15 focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-300"
        >
          <InboxIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">
            {t('formMemory.bar.review', { count: pendingReview })}
          </span>
          <span className="shrink-0 underline-offset-2">{t('formMemory.bar.openReview')}</span>
        </button>
      )}
      {!needsAccess && frameAccess.length > 0 && (
        <p className="mb-2 flex min-h-6 items-center gap-1.5 text-xs text-muted-foreground">
          <FrameIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate" title={frameAccess.join('\n')}>
            {t('formMemory.bar.frames', { count: frameAccess.length })}
          </span>
          <button
            type="button"
            onClick={() => onAllowAccess(frameAccess)}
            disabled={busy === 'access'}
            className="shrink-0 cursor-pointer rounded-sm font-medium text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {t('formMemory.bar.allowFrames')}
          </button>
        </p>
      )}
      {needsAccess ? (
        <Button
          className="h-11 w-full text-sm"
          onClick={() => onAllowAccess([topOrigin, ...frameAccess].filter(Boolean))}
          disabled={busy === 'access'}
        >
          <KeyRoundIcon aria-hidden />
          {t('formMemory.bar.allow')}
        </Button>
      ) : (
        <>
          {visibleValues.length > 0 && (
            <ValueList values={visibleValues} label={visibleValuesLabel} />
          )}
          <div className="flex gap-2">
            <ActionButton
              action="clear"
              label={t('formMemory.bar.clear')}
              shortcut={shortcut.clear}
              enabled={canClear}
              busy={busy === 'clear'}
              variant="outline"
              onAction={onAction}
            />
            <ActionButton
              action="fill"
              label={t('formMemory.bar.fill')}
              shortcut={shortcut.fill}
              enabled={canFill}
              busy={busy === 'fill'}
              variant="default"
              onAction={onAction}
            />
          </div>
        </>
      )}
    </div>
  )
}

function ActionButton({
  action,
  label,
  shortcut,
  enabled,
  busy,
  variant,
  onAction,
}: {
  action: FillBarAction
  label: string
  shortcut: string
  enabled: boolean
  busy: boolean
  variant: 'default' | 'outline'
  onAction: (action: FillBarAction) => void
}) {
  const Icon = action === 'clear' ? BrushCleaningIcon : WandSparklesIcon
  return (
    <Button
      variant={variant}
      className="relative h-11 min-w-0 flex-1 overflow-hidden text-sm"
      onClick={() => onAction(action)}
      disabled={!enabled}
      aria-keyshortcuts={shortcut || undefined}
    >
      {busy ? (
        <Loader2Icon className="motion-safe:animate-spin" aria-hidden />
      ) : (
        <Icon aria-hidden />
      )}
      <span className="truncate">{label}</span>
      {shortcut && (
        <kbd
          aria-hidden
          className={cn(
            'absolute right-2 hidden rounded border px-1.5 py-0.5 font-sans text-[10px] leading-none font-medium @[300px]:inline',
            variant === 'outline'
              ? 'border-border bg-muted text-muted-foreground'
              : 'border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground/85',
          )}
        >
          {shortcut}
        </kbd>
      )}
    </Button>
  )
}
