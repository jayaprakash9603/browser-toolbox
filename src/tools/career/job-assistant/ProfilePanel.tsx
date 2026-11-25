import { useMemo } from 'react'

import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'

import { useAutofillProfile } from './api'

const PROFILE_FIELDS = [
  { key: 'full_name', label: 'Full name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'location', label: 'Location' },
  { key: 'linkedin', label: 'LinkedIn' },
] as const

export function ProfilePanel() {
  const profile = useAutofillProfile()
  const values = useMemo(() => profile.data?.global ?? {}, [profile.data?.global])

  if (profile.isLoading) return <AppLoadingSkeleton variant="tool" label="Profile" />

  return (
    <div className="space-y-4 p-4">
      <p className="text-sm text-muted-foreground">
        Profile fields mirror your backend autofill memory. Editing here is local until profile write APIs ship.
      </p>
      <FieldGrid fields={PROFILE_FIELDS} values={values} />
    </div>
  )
}

function FieldGrid({
  fields,
  values,
}: {
  fields: readonly { key: string; label: string }[]
  values: Record<string, string>
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((field) => (
        <ProfileField key={field.key} label={field.label} value={values[field.key] ?? ''} />
      ))}
    </div>
  )
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input defaultValue={value} placeholder={label} />
    </div>
  )
}