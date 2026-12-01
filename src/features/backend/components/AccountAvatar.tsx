import { useEffect, useState } from 'react'

import type { BackendAccountSnapshot } from '@/core/backend'
import { profileInitials } from '@/features/backend/profileInitials'
import { useBackend } from '@/features/backend/hooks'
import { cn } from '@/shared/utils/cn'

const SIZE_CLASS = {
  sm: 'size-8 text-[11px]',
  md: 'size-16 text-xl',
  lg: 'size-20 text-2xl',
} as const

function useUploadedAvatar(enabled: boolean): string | null {
  const { request } = useBackend()
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let revoked: string | null = null
    let cancelled = false
    void (async () => {
      try {
        const result = await request({
          path: '/api/v1/users/me/avatar',
          responseEncoding: 'base64',
        })
        if (!result || cancelled) return
        const mime = result.headers['content-type']?.split(';')[0] || 'image/jpeg'
        const binary = atob(result.body)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
        const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
        revoked = url
        if (!cancelled) setSrc(url)
      } catch {
        if (!cancelled) setSrc(null)
      }
    })()
    return () => {
      cancelled = true
      if (revoked) URL.revokeObjectURL(revoked)
    }
  }, [enabled, request])

  return enabled ? src : null
}

export function AccountAvatar({
  account,
  size = 'sm',
  showUnverified = false,
  className,
}: {
  account: Pick<
    BackendAccountSnapshot,
    'email' | 'displayName' | 'verified' | 'avatarUrl' | 'avatarUploaded'
  >
  size?: keyof typeof SIZE_CLASS
  showUnverified?: boolean
  className?: string
}) {
  const unverified = showUnverified && !account.verified
  const pip = size === 'sm' ? 'size-2' : 'size-2.5'
  const uploadedSrc = useUploadedAvatar(account.avatarUploaded === true)
  const photo = account.avatarUploaded ? uploadedSrc : account.avatarUrl

  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'flex items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary',
          SIZE_CLASS[size],
        )}
        aria-hidden
      >
        {photo ? (
          <img
            src={photo}
            alt=""
            referrerPolicy="no-referrer"
            className="size-full object-cover"
          />
        ) : (
          profileInitials(account)
        )}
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
