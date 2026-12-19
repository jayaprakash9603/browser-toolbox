import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DEFAULT_POM_TEMPLATES,
  type PomAction,
  type PomLanguage,
  type PomTemplates,
} from '@/core/engines/selector-studio'
import { Button } from '@/shared/components/ui/button'
import { Textarea } from '@/shared/components/ui/textarea'

export type PomTemplateSet = Record<PomLanguage, PomTemplates>

const LANGUAGES: readonly PomLanguage[] = ['jscs', 'javacs']
const ACTIONS: readonly PomAction[] = ['click', 'send', 'text', 'attr']

/** Same names as the page-object snippet labels in the Code tab. */
const LANGUAGE_NAME: Record<PomLanguage, string> = {
  jscs: 'Protractor (JS)',
  javacs: 'Selenium Java',
}

/**
 * One template field. The draft is committed on blur, so typing does not write to storage on every key. The parent
 * keys this component by the saved value, so a reset shows up in the field straight away.
 */
function TemplateField({
  label,
  value,
  onCommit,
}: {
  label: string
  value: string
  onCommit: (next: string) => void
}) {
  const [draft, setDraft] = useState(value)
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <Textarea
        value={draft}
        rows={3}
        spellCheck={false}
        className="min-h-0 font-mono text-[11px] leading-snug"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== value) onCommit(draft)
        }}
      />
    </label>
  )
}

/** Page-object templates for the POM snippets. Collapsed by default: each language has four fields. */
export function PomTemplatesEditor({
  value,
  onChange,
}: {
  value: PomTemplateSet
  onChange: (next: PomTemplateSet) => void
}) {
  const { t } = useTranslation()

  const setField = (language: PomLanguage, action: PomAction, text: string) => {
    onChange({ ...value, [language]: { ...value[language], [action]: text } })
  }

  const resetLanguage = (language: PomLanguage) => {
    onChange({ ...value, [language]: { ...DEFAULT_POM_TEMPLATES[language] } })
  }

  return (
    <details className="group rounded-md border bg-background">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-[11px] font-medium text-[#202124]">
        {t('studio.pom.title')}
        <span
          aria-hidden
          className="text-[10px] text-muted-foreground transition-transform group-open:rotate-180"
        >
          ▾
        </span>
      </summary>
      <div className="flex flex-col gap-4 border-t px-2.5 py-2.5">
        <p className="text-[10px] leading-snug text-muted-foreground">{t('studio.pom.help')}</p>
        {LANGUAGES.map((language) => (
          <div
            key={language}
            role="group"
            aria-label={LANGUAGE_NAME[language]}
            className="flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[#202124]">{LANGUAGE_NAME[language]}</p>
              <Button size="xs" variant="ghost" onClick={() => resetLanguage(language)}>
                {t('studio.pom.reset')}
              </Button>
            </div>
            {ACTIONS.map((action) => (
              <TemplateField
                key={`${language}:${action}:${value[language][action]}`}
                label={t(`studio.pom.action.${action}`)}
                value={value[language][action]}
                onCommit={(text) => setField(language, action, text)}
              />
            ))}
          </div>
        ))}
      </div>
    </details>
  )
}
