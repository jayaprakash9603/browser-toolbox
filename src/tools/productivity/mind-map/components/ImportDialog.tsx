import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { importMapText, parseAny, type ImportMode } from '@/core/mindmap/importer'
import {
  isBackupText,
  parseBackupBundle,
  restoreBackupAsCopies,
  type InputFormat,
  type MindMapIssue,
} from '@/core/mindmap'
import { Button } from '@/shared/components/ui/button'
import { Label } from '@/shared/components/ui/label'
import { MindMapSelect } from './MindMapSelect'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Textarea } from '@/shared/components/ui/textarea'
import { parseRoadmapText, type RoadmapParseResult } from '@/core/roadmap/parse'
import { ROADMAP_FORMAT } from '@/core/roadmap/types'

/**
 * Roadmap JSON is recognised by its format marker and opens in the roadmap view instead of
 * the mind map importer. Returns null for anything that is not a roadmap.
 */
function roadmapResult(text: string): RoadmapParseResult | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof raw !== 'object' || raw === null) return null
  if ((raw as { format?: unknown }).format !== ROADMAP_FORMAT) return null
  return parseRoadmapText(text)
}

type Feedback =
  | { kind: 'none' }
  | { kind: 'valid'; warnings: number }
  | { kind: 'invalid'; issues: MindMapIssue[] }
  | { kind: 'error'; message: string }

/**
 * Import JSON or YAML text. Validation runs before any write, so a failed import changes nothing.
 * "Replace" stores the current content as a `pre-import` version first.
 */
export function ImportDialog({
  open,
  mapId,
  onOpenChange,
  beforeApply,
  onReplaced,
  onCreated,
  onRoadmap,
}: {
  open: boolean
  mapId: string
  onOpenChange: (open: boolean) => void
  /** Saves pending edits so the pre-import snapshot includes them. */
  beforeApply: () => Promise<void>
  onReplaced: () => void
  onCreated: (newMapId: string) => void
  /** Receives roadmap files; the dialog closes and the roadmap view opens instead. */
  onRoadmap: (result: RoadmapParseResult) => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [format, setFormat] = useState<InputFormat>('auto')
  const [feedback, setFeedback] = useState<Feedback>({ kind: 'none' })
  const [busy, setBusy] = useState(false)

  const reset = () => {
    setText('')
    setFeedback({ kind: 'none' })
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  /** Opens a roadmap in the roadmap view. Returns true when the text was a roadmap. */
  const routeRoadmap = (): boolean => {
    const roadmap = roadmapResult(text)
    if (!roadmap) return false
    onRoadmap(roadmap)
    handleOpenChange(false)
    return true
  }

  const check = () => {
    if (routeRoadmap()) return
    const parsed = parseAny(text, format)
    setFeedback(
      parsed.ok
        ? { kind: 'valid', warnings: parsed.warnings.length }
        : { kind: 'invalid', issues: parsed.errors },
    )
  }

  /** Backup files restore as new copies only; they never replace an existing map. */
  const restoreBackup = async () => {
    setBusy(true)
    try {
      const parsed = parseBackupBundle(text)
      if (!parsed.ok) {
        setFeedback({ kind: 'error', message: parsed.message })
        return
      }
      const ids = await restoreBackupAsCopies(parsed.bundle)
      for (const id of ids) onCreated(id)
      handleOpenChange(false)
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setBusy(false)
    }
  }

  const apply = async (mode: ImportMode) => {
    if (routeRoadmap()) return
    setBusy(true)
    try {
      if (mode === 'replace') await beforeApply()
      const outcome = await importMapText(text, { mode, mapId, format })
      if (!outcome.ok) {
        setFeedback({ kind: 'invalid', issues: outcome.errors })
        return
      }
      if (mode === 'new') {
        onCreated(outcome.mapId)
      } else {
        onReplaced()
      }
      handleOpenChange(false)
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setBusy(false)
    }
  }

  const loadFile = async (file: File | undefined) => {
    if (!file) return
    const content = await file.text()
    const roadmap = roadmapResult(content)
    if (roadmap) {
      onRoadmap(roadmap)
      handleOpenChange(false)
      return
    }
    setText(content)
    setFeedback({ kind: 'none' })
  }

  const hasText = text.trim().length > 0
  const backup = hasText && isBackupText(text)

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('mindmap.io.importTitle')}</DialogTitle>
          <DialogDescription>
            {t('mindmap.io.importHint')} {t('mindmap.io.importXmlHint')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Label className="flex items-center gap-2 text-sm font-normal">
            {t('mindmap.io.format')}
            <MindMapSelect
              ariaLabel={t('mindmap.io.format')}
              value={format}
              options={[
                { value: 'auto', label: t('mindmap.io.formatAuto') },
                { value: 'json', label: 'JSON' },
                { value: 'yaml', label: 'YAML' },
              ]}
              onValueChange={(value) => setFormat(value as InputFormat)}
              triggerClassName="w-44"
            />
          </Label>
          <Button asChild variant="outline" size="sm">
            <label className="cursor-pointer">
              {t('mindmap.io.file')}
              <input
                type="file"
                accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml"
                className="sr-only"
                onChange={(event) => void loadFile(event.target.files?.[0])}
              />
            </label>
          </Button>
        </div>

        <Textarea
          aria-label={t('mindmap.io.importTitle')}
          className="min-h-56 font-mono text-xs"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setFeedback({ kind: 'none' })
          }}
        />

        {feedback.kind === 'valid' ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('mindmap.io.valid', { count: feedback.warnings })}
          </p>
        ) : null}
        {feedback.kind === 'invalid' ? (
          <ul role="alert" className="max-h-40 space-y-1 overflow-auto text-sm text-destructive">
            {feedback.issues.map((issue, index) => (
              <li key={`${issue.code}-${index}`}>
                {issue.line > 0
                  ? `${t('mindmap.io.location', { line: issue.line, column: issue.column })}: `
                  : ''}
                {issue.message}
                {issue.hint ? ` (${issue.hint})` : ''}
              </li>
            ))}
          </ul>
        ) : null}
        {feedback.kind === 'error' ? (
          <p role="alert" className="text-sm text-destructive">
            {t('mindmap.io.failed', { message: feedback.message })}
          </p>
        ) : null}

        <p className="text-xs text-muted-foreground">{t('mindmap.io.replaceHint')}</p>

        <DialogFooter className="flex-wrap gap-2">
          {backup ? (
            <Button type="button" disabled={busy} onClick={() => void restoreBackup()}>
              {t('mindmap.import.backupRestore')}
            </Button>
          ) : null}
          <Button type="button" variant="outline" disabled={!hasText || busy} onClick={check}>
            {t('mindmap.io.validate')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!hasText || busy || backup}
            onClick={() => void apply('new')}
          >
            {t('mindmap.io.asNew')}
          </Button>
          <Button
            type="button"
            disabled={!hasText || busy || backup}
            onClick={() => void apply('replace')}
          >
            {t('mindmap.io.replace')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
