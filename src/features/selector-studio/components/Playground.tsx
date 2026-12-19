import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { seleniumJavaLocator, type SelectorCandidate } from '@/core/engines/selector-studio'
import { Button } from '@/shared/components/ui/button'
import { CopyButton } from '@/shared/components/CopyButton'
import { cn } from '@/shared/utils/cn'
import { isValidXPath, xPathToCss } from '@letxpath/conversion'

const CodeEditor = lazy(() =>
  import('@/shared/components/CodeEditor').then((module) => ({ default: module.CodeEditor })),
)

/** CSS equivalent of a plain XPath, or null when the converter cannot express it. */
function cssEquivalentOf(xpath: string): string | null {
  if (!xpath.trim() || !isValidXPath(xpath)) return null
  const css = xPathToCss(xpath)
  return css.startsWith('Invalid or unsupported') || css === 'Missing XPath expression' ? null : css
}

export function Playground({
  candidate,
  onValidate,
  onReset,
  onClose,
}: {
  candidate: SelectorCandidate | null
  onValidate: (kind: 'css' | 'xpath', expression: string) => void
  onReset: () => void
  onClose?: () => void
}) {
  const { t } = useTranslation()
  const [kind, setKind] = useState<'css' | 'xpath'>(candidate?.kind ?? 'css')
  const [value, setValue] = useState(candidate?.expression ?? '')
  const seedId = useRef(candidate?.id)

  useEffect(() => {
    if (!candidate) return
    const manualEdit = candidate.id.startsWith('edit:')
    if (manualEdit && seedId.current?.startsWith('edit:')) return
    if (candidate.id !== seedId.current) {
      seedId.current = candidate.id
      setKind(candidate.kind)
      setValue(candidate.expression)
    }
  }, [candidate])

  // The count belongs to the last validated expression, which is the candidate once validation has run.
  const count = candidate?.matchCount ?? null
  let countText: string | null = null
  if (count === 0) countText = t('studio.zero')
  else if (count === 1) countText = t('studio.hub.uniqueCount', { count })
  else if (count != null) countText = t('studio.hub.matchCount', { count })

  const css = kind === 'xpath' ? cssEquivalentOf(value) : null
  const javaLine = value.trim() ? `WebElement ele = ${seleniumJavaLocator(kind, value)};` : ''

  const useCss = () => {
    if (!css) return
    setKind('css')
    setValue(css)
    onValidate('css', css)
  }

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <h3 className="text-[11px] font-semibold text-[#202124]">{t('studio.playground')}</h3>
        <div className="ml-auto flex gap-1">
          {(['css', 'xpath'] as const).map((item) => (
            <Button
              key={item}
              size="xs"
              variant={kind === item ? 'default' : 'outline'}
              onClick={() => setKind(item)}
            >
              {t(`studio.kind.${item}`)}
            </Button>
          ))}
          {onClose ? (
            <Button size="xs" variant="outline" onClick={onClose} className="ml-1">
              {t('studio.hub.closePlayground')}
            </Button>
          ) : null}
        </div>
      </div>
      <p className="text-[11px] text-[#5f6368]">{t('studio.playgroundHint')}</p>
      <Suspense fallback={<div className="h-24 rounded-md border bg-muted/30" />}>
        <CodeEditor
          value={value}
          language={kind === 'css' ? 'css' : 'xml'}
          ariaLabel={t('studio.expression')}
          wrap
          className={cn('min-h-24 overflow-hidden rounded-md border')}
          onChange={(next) => {
            setValue(next)
            onValidate(kind, next)
          }}
        />
      </Suspense>
      <div className="flex flex-col gap-1.5 text-[11px] text-[#5f6368]">
        {countText && <p>{countText}</p>}
        {kind === 'xpath' && value.trim() !== '' && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span>{t('studio.playground.cssEquivalent')}:</span>
            {css ? (
              <>
                <code
                  className="min-w-0 max-w-full truncate rounded bg-[#f6f8fa] px-1 py-0.5 font-mono text-[10px] text-[#202124]"
                  title={css}
                >
                  {css}
                </code>
                <CopyButton text={css} size="xs" />
                <Button size="xs" variant="outline" onClick={useCss}>
                  {t('studio.playground.useCss')}
                </Button>
              </>
            ) : (
              <span>{t('studio.playground.noCss')}</span>
            )}
          </div>
        )}
        {javaLine && (
          <div className="flex min-w-0 flex-col gap-1">
            <span>{t('studio.playground.javaLine')}</span>
            <div className="flex min-w-0 items-center gap-1.5">
              <code
                className="min-w-0 flex-1 truncate rounded bg-[#f6f8fa] px-1 py-0.5 font-mono text-[10px] text-[#202124]"
                title={javaLine}
              >
                {javaLine}
              </code>
              <CopyButton text={javaLine} size="xs" />
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <CopyButton text={value} size="xs" />
        <Button size="xs" variant="outline" onClick={onReset} disabled={!candidate}>
          {t('studio.reset')}
        </Button>
      </div>
    </section>
  )
}
