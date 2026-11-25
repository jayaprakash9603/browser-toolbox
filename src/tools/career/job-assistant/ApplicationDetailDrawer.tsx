import { RotateCcwIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'

import { type ApplicationRow, useUndoApplication } from './api'

export function ApplicationDetailDrawer({
  application,
  open,
  onOpenChange,
}: {
  application: ApplicationRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const undo = useUndoApplication()
  if (!application) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{application.title ?? 'Untitled application'}</SheetTitle>
          <SheetDescription>Application details and recent status.</SheetDescription>
        </SheetHeader>
        <dl className="mt-4 space-y-3 text-sm">
          <DetailRow label="Status">
            <Badge variant="secondary">{application.status}</Badge>
          </DetailRow>
          <DetailRow label="Applied">
            {application.applied_at ? new Date(application.applied_at).toLocaleString() : '—'}
          </DetailRow>
          <DetailRow label="Updated">
            {new Date(application.updated_at).toLocaleString()}
          </DetailRow>
          <DetailRow label="Job id">{application.job_id ?? '—'}</DetailRow>
        </dl>
        <div className="mt-6">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={undo.isPending}
            onClick={() => void undo.mutateAsync(application.id)}
          >
            <RotateCcwIcon className="size-3.5" aria-hidden />
            Undo last transition
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}