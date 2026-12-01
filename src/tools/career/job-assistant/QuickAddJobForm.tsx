import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'

import { useCreateApplication, useQuickAddJob } from './api'

export function QuickAddJobForm({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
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
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add job</DialogTitle>
          <DialogDescription>Save a role to your pipeline. Tracking is optional.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Job title"
            aria-label="Job title"
            autoFocus
          />
          <Input
            value={company}
            onChange={(event) => setCompany(event.target.value)}
            placeholder="Company"
            aria-label="Company"
          />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={alsoTrack}
              onChange={(event) => setAlsoTrack(event.target.checked)}
            />
            Track as application
          </label>
          <DialogFooter>
            <Button type="submit" disabled={!title.trim() || pending} className="gap-1.5">
              <PlusIcon className="size-3.5" aria-hidden />
              Add job
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
