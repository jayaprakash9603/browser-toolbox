import { FileTextIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Textarea } from '@/shared/components/ui/textarea'

import { useResumes, useSaveResume } from './api'

export function ResumePanel() {
  const resumes = useResumes()
  const save = useSaveResume()
  const [label, setLabel] = useState('Primary resume')
  const [summary, setSummary] = useState('')

  if (resumes.isLoading) return <AppLoadingSkeleton variant="tool" label="Resumes" />

  const rows = resumes.data?.data ?? []

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <form
        className="space-y-2 rounded-lg border p-3"
        onSubmit={(event) => {
          event.preventDefault()
          void save.mutateAsync({ label: label.trim() || 'Resume', summary: summary.trim() }).then(() => {
            setSummary('')
          })
        }}
      >
        <p className="text-sm font-medium">New resume</p>
        <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Label" />
        <Textarea
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          placeholder="Short summary or pasted resume text"
          rows={4}
        />
        <Button type="submit" size="sm" disabled={!summary.trim() || save.isPending}>
          <PlusIcon className="size-3.5" aria-hidden />
          Save resume
        </Button>
      </form>
      <ul className="space-y-2 overflow-auto text-sm">
        {rows.map((row) => (
          <li key={row.id} className="flex items-start gap-2 rounded-md border p-3">
            <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div>
              <p className="font-medium">{row.label}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(row.created_at).toLocaleDateString()}
              </p>
              {typeof row.parsed?.summary === 'string' ? (
                <p className="mt-1 text-muted-foreground">{row.parsed.summary}</p>
              ) : null}
            </div>
          </li>
        ))}
        {rows.length === 0 ? <p className="text-muted-foreground">No resumes saved yet.</p> : null}
      </ul>
    </div>
  )
}