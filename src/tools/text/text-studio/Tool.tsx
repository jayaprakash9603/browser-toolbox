import { useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { WandSparklesIcon } from 'lucide-react'

import {
  CASE_STYLES,
  cleanWhitespace,
  convertCase,
  DEFAULT_WHITESPACE_OPTIONS,
  removeDuplicateLines,
  type WhitespaceOptions,
} from '@/core/engines/text'
import type { EditorSelection } from '@/shared/components/CodeEditor'
import { ToolPage } from '@/shared/components/ToolPage'
import { TextEditor } from '@/shared/components/TextEditor'
import { Button } from '@/shared/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { useTransformTool } from '../_shared'

interface Transform {
  label: string
  apply: (text: string) => string
}

interface MenuAnchor {
  x: number
  y: number
}

const NO_CLEAN_OPTIONS: WhitespaceOptions = {
  trimLines: false,
  collapseSpaces: false,
  removeLeading: false,
  removeTrailing: false,
  normalizeLineBreaks: false,
  removeBlankLines: false,
}

const CLEAN_ACTIONS: { label: string; options: WhitespaceOptions }[] = [
  { label: 'Full clean', options: DEFAULT_WHITESPACE_OPTIONS },
  { label: 'Trim line edges', options: { ...NO_CLEAN_OPTIONS, trimLines: true } },
  { label: 'Collapse repeated spaces', options: { ...NO_CLEAN_OPTIONS, collapseSpaces: true } },
  { label: 'Normalize line breaks', options: { ...NO_CLEAN_OPTIONS, normalizeLineBreaks: true } },
  { label: 'Remove blank lines', options: { ...NO_CLEAN_OPTIONS, removeBlankLines: true } },
]

const CASE_TRANSFORMS: Transform[] = CASE_STYLES.map((style) => ({
  label: style.label,
  apply: (text) => convertCase(text, style.id),
}))

const CLEAN_TRANSFORMS: Transform[] = [
  ...CLEAN_ACTIONS.map((action) => ({
    label: action.label,
    apply: (text: string) => cleanWhitespace(text, action.options),
  })),
  {
    label: 'Tidy trailing spaces and blank runs',
    apply: (text) => text.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n'),
  },
]

const LINE_TRANSFORMS: Transform[] = [
  {
    label: 'Remove duplicate lines',
    apply: (text) => removeDuplicateLines(text, { caseSensitive: false, trimFirst: true }).output,
  },
]

const SAMPLE_TEXT = 'Try an example text.\nTry another line.'

export default function TextStudioTool() {
  const { t } = useTranslation()
  const tool = useTransformTool('text.studio')
  const [input, setInput] = useState('')
  const [selection, setSelection] = useState<EditorSelection>({ from: 0, to: 0 })
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const hasText = input.length > 0

  const runTransform = (transform: Transform) => {
    const hasSelection = selection.to > selection.from
    const from = hasSelection ? Math.min(selection.from, input.length) : 0
    const to = hasSelection ? Math.min(selection.to, input.length) : input.length
    const next = input.slice(0, from) + transform.apply(input.slice(from, to)) + input.slice(to)
    setInput(next)
    setNotice(`${transform.label} · ${hasSelection ? 'selection' : 'whole text'}`)
    setMenuAnchor(null)
  }

  const openMenuAtPointer = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    setMenuAnchor({ x: event.clientX, y: event.clientY })
  }

  const openMenuFromButton = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setMenuAnchor({ x: rect.left, y: rect.bottom + 4 })
  }

  const renderTransformItems = (transforms: Transform[]) =>
    transforms.map((transform) => (
      <DropdownMenuItem
        key={transform.label}
        disabled={!hasText}
        onSelect={() => runTransform(transform)}
      >
        {transform.label}
      </DropdownMenuItem>
    ))

  return (
    <ToolPage tool={tool} contentClassName="flex min-h-0 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col" onContextMenu={openMenuAtPointer}>
        <TextEditor
          value={input}
          onChange={(next) => {
            setInput(next)
            setNotice(null)
          }}
          onSelectionChange={setSelection}
          fill
          enableSearch={false}
          label={t('common.input')}
          ariaLabel={t('text.input')}
          placeholder="Paste or type text…"
          status={notice ? { tone: 'valid', text: notice } : null}
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1.5"
                disabled={!hasText}
                onClick={openMenuFromButton}
              >
                <WandSparklesIcon className="size-3.5" aria-hidden />
                Transform
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7"
                onClick={() => {
                  setInput(SAMPLE_TEXT)
                  setNotice(null)
                }}
              >
                Try example
              </Button>
            </>
          }
        />

        <DropdownMenu
          open={menuAnchor !== null}
          onOpenChange={(open) => {
            if (!open) setMenuAnchor(null)
          }}
        >
          <DropdownMenuTrigger asChild>
            <span
              aria-hidden
              className="pointer-events-none fixed size-px"
              style={{ left: menuAnchor?.x ?? 0, top: menuAnchor?.y ?? 0 }}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-48">
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={!hasText}>Convert case</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 overflow-y-auto">
                {renderTransformItems(CASE_TRANSFORMS)}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={!hasText}>Clean whitespace</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {renderTransformItems(CLEAN_TRANSFORMS)}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            {renderTransformItems(LINE_TRANSFORMS)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </ToolPage>
  )
}
