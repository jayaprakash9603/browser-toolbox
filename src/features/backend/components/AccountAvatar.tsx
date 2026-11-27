import type { BackendAccountSnapshot } from '@/core/backend'
import { profileInitials } from '@/features/backend/profileInitials'
import { cn } from '@/shared/utils/cn'

const SIZE_CLASS = {
  sm: 'size-7 text-[11px]',
  md: 'size-16 text-xl',
  lg: 'size-20 text-2xl',
} as const

export function AccountAvatar({
  account,
  size = 'sm',
  showUnverified = false,
  className,
}: {
  account: Pick<BackendAccountSnapshot, 'email' | 'displayName' | 'verified'>
  size?: keyof typeof SIZE_CLASS
  showUnverified?: boolean
  className?: string
}) {
  const unverified = showUnverified && !account.verified
  const pip = size === 'sm' ? 'size-2' : 'size-2.5'

  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'flex items-center justify-center rounded-full bg-primary/10 font-semibold text-primary',
          SIZE_CLASS[size],
        )}
        aria-hidden
      >
        {profileInitials(account)}
      </span>
      {unverified ? (
        <span
          className={cn(
            'absolute right-0 bottom-0 rounded-full bg-amber-500 ring-2 ring-background',
            pip,
          )}
          aria-hidden
        />
      ) : null}
    </span>
  )
}
