import { useEffect, useState } from 'react'

import { profileInitials } from '@/features/backend/profileInitials'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { AdminUser } from '@/features/admin-console/types'
import { cn } from '@/shared/utils/cn'

function useAdminUploadedAvatar(userId: string, enabled: boolean): string | null {
  const { send } = useAdminRequest()
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let revoked: string | null = null
    let cancelled = false
    void (async () => {
      try {
        const result = await send<string>(`/users/${userId}/avatar`, { responseEncoding: 'base64', stepUp: false })
        if (cancelled) return
        const mime = result.headers['content-type']?.split(';')[0] || 'image/jpeg'
        const binary = atob(result.data)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
        const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
        revoked = url
        setSrc(url)
      } catch {
        if (!cancelled) setSrc(null)
      }
    })()
    return () => {
      cancelled = true
      if (revoked) URL.revokeObjectURL(revoked)
    }
  }, [enabled, send, userId])

  return enabled ? src : null
}

export function AdminUserAvatar({
  user,
  className,
}: {
  user: Pick<AdminUser, 'id' | 'email' | 'display_name' | 'avatar_url' | 'avatar_uploaded'>
  className?: string
}) {
  const uploaded = useAdminUploadedAvatar(user.id, user.avatar_uploaded)
  const photo = user.avatar_uploaded ? uploaded : user.avatar_url
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-[11px] font-semibold text-primary',
        className,
      )}
      aria-hidden
    >
      {photo ? (
        <img src={photo} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
      ) : (
        profileInitials({ email: user.email, displayName: user.display_name })
      )}
    </span>
  )
}
