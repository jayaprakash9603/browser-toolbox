import { useEffect, useRef, type ReactNode } from 'react'
import { CircleAlertIcon } from 'lucide-react'

import { Link } from '@/app/router'
import type { FormattedBackendProblem } from '@/core/backend/problem'

export function AuthErrorAlert({
  problem,
  extra,
}: {
  problem: FormattedBackendProblem
  extra?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.focus()
  }, [problem.detail])

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-destructive/30"
    >
      <div className="flex gap-3">
        <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm font-semibold text-destructive">{problem.title}</p>
          <p className="text-sm leading-relaxed text-foreground">{problem.detail}</p>
          {problem.hint ? (
            <p className="text-xs leading-relaxed text-muted-foreground">{problem.hint}</p>
          ) : null}
          {problem.code === 'auth.invalid_credentials' ? (
            <p className="text-xs leading-relaxed">
              <Link to="/auth/forgot" className="text-primary underline-offset-2 hover:underline">
                Forgot password
              </Link>
              {' · '}
              <Link to="/auth/register" className="text-primary underline-offset-2 hover:underline">
                Create an account
              </Link>
            </p>
          ) : extra ?? null}
        </div>
      </div>
    </div>
  )
}