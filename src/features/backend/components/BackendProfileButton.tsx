import { Link } from '@/app/router'
import type { BackendAccountSnapshot } from '@/core/backend'
import { profileInitials } from '@/features/backend/profileInitials'
import { Button } from '@/shared/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip'

export function BackendProfileButton({ account }: { account: BackendAccountSnapshot }) {
  const label = account.displayName?.trim()
    ? `${account.displayName.trim()} (${account.email})`
    : account.email

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          asChild
          variant="ghost"
          size="icon"
          aria-label={`Account: ${account.email}`}
        >
          <Link to="/settings#integrations" className="flex items-center justify-center">
            <span
              className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary"
              aria-hidden
            >
              {profileInitials(account)}
            </span>
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}