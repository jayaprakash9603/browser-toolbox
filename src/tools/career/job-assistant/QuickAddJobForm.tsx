import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'

import { useCreateApplication, useQuickAddJob } from './api'

export function QuickAddJobForm() {
  const quickAdd = useQuickAddJob()
  const createApplication = useCreateApplication()
  const [title, setTitle] = useState('')
  const [company, setCompany] = useState('')
  const [alsoTrack, setAlsoTrack] = useState(true)
  const pending = quickAdd.isPending || createApplication.isPending

  const submit = async () => {
    const trimmed = title.trim()
    if (!trimmed) return
    const job = await quickAdd.mutateAsync({
      title: trimmed,
      company_name: company.trim() || undefined,
    })
    if (alsoTrack) {
      await createApplication.mutateAsync({ title: trimmed, job_id: job.id, status: 'saved' })
    }
    setTitle('')
    setCompany('')
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2 border-t bg-muted/10 p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Job title"
        className="min-w-40 flex-1"
        aria-label="Job title"
      />
      <Input
        value={company}
        onChange={(event) => setCompany(event.target.value)}
        placeholder="Company"
        className="min-w-32 flex-1"
        aria-label="Company"
      />
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <input
          type="checkbox"
          checked={alsoTrack}
          onChange={(event) => setAlsoTrack(event.target.checked)}
        />
        Track as application
      </label>
      <Button type="submit" size="sm" disabled={!title.trim() || pending}>
        <PlusIcon className="size-3.5" aria-hidden />
        Quick add
      </Button>
    </form>
  )
}