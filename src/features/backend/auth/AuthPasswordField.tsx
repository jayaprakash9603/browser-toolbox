import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'

export function AuthPasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  required,
  invalid,
  describedBy,
  hint,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  required?: boolean
  invalid?: boolean
  describedBy?: string
  hint?: ReactNode
}) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const toggleLabel = visible ? t('account.hidePassword') : t('account.showPassword')

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="pr-10"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-1/2 right-0.5 size-8 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-pressed={visible}
          aria-label={toggleLabel}
          onClick={() => setVisible((open) => !open)}
        >
          {visible ? <EyeOffIcon className="size-4" aria-hidden /> : <EyeIcon className="size-4" aria-hidden />}
        </Button>
      </div>
      {hint}
    </div>
  )
}
