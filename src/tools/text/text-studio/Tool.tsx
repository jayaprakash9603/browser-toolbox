import { useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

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
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/shared/components/ui/context-menu'
import { useTransformTool } from '../_shared'

interface Transform {
  label: string
  apply: (text: string) => string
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

function isEditorChrome(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('header, footer') !== null
}

export default function TextStudioTool() {
  const { t } = useTranslation()
  const tool = useTransformTool('text.studio')
  const [input, setInput] = useState('')
  const [selection, setSelection] = useState<EditorSelection>({ from: 0, to: 0 })
  const [notice, setNotice] = useState<string | null>(null)

  const hasText = input.length > 0

  const runTransform = (transform: Transform) => {
    const hasSelection = selection.to > selection.from
    const from = hasSelection ? Math.min(selection.from, input.length) : 0
    const to = hasSelection ? Math.min(selection.to, input.length) : input.length
    const next = input.slice(0, from) + transform.apply(input.slice(from, to)) + input.slice(to)
    setInput(next)
    setNotice(`${transform.label} · ${hasSelection ? 'selection' : 'whole text'}`)
  }

  const handleContextMenu = (event: MouseEvent<HTMLSpanElement>) => {
    if (!hasText || isEditorChrome(event.target)) event.preventDefault()
  }

  const renderTransformItems = (transforms: Transform[]) =>
    transforms.map((transform) => (
      <ContextMenuItem key={transform.label} onSelect={() => runTransform(transform)}>
        {transform.label}
      </ContextMenuItem>
    ))

  return (
    <ToolPage tool={tool} contentClassName="flex min-h-0 flex-col overflow-hidden">
      <ContextMenu>
        <ContextMenuTrigger
          className="flex min-h-0 flex-1 flex-col"
          onContextMenu={handleContextMenu}
        >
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
            placeholder="Paste or type text, then right-click to transform it"
            status={notice ? { tone: 'valid', text: notice } : null}
            actions={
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
            }
          />
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
          <ContextMenuSub>
            <ContextMenuSubTrigger>Convert case</ContextMenuSubTrigger>
            <ContextMenuSubContent className="max-h-80 overflow-y-auto">
              {renderTransformItems(CASE_TRANSFORMS)}
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSub>
            <ContextMenuSubTrigger>Clean whitespace</ContextMenuSubTrigger>
            <ContextMenuSubContent>{renderTransformItems(CLEAN_TRANSFORMS)}</ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSeparator />
          {renderTransformItems(LINE_TRANSFORMS)}
        </ContextMenuContent>
      </ContextMenu>
    </ToolPage>
  )
}
