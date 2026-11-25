import type { ReactNode } from 'react'

import { BackendConnectionIndicator } from '@/features/backend/components/BackendConnectionIndicator'
import { BackButton } from '@/shared/components/BackButton'

export function AuthFormShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex h-full w-full max-w-md flex-col gap-5 px-6 py-6">
      <BackButton />
      <BackendConnectionIndicator />
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  )
}