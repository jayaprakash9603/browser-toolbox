import type { ReactNode } from 'react'

import { Link, useRouter } from '@/app/router'
import { useAuth } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'

export function AuthGate({ children }: { children: ReactNode }) {
  const { path } = useRouter()
  const { isAuthenticated, connection } = useAuth()

  if (path.startsWith('/auth/')) return children
  if (connection === 'authenticated' && isAuthenticated) return children

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-sm text-muted-foreground">Sign in to your connected backend to continue.</p>
      <Button asChild size="sm">
        <Link to="/auth/login">Sign in</Link>
      </Button>
    </div>
  )
}