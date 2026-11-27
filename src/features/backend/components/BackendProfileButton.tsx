import * as PopoverPrimitive from '@radix-ui/react-popover'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { LogOutIcon, SettingsIcon, UserRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Link, useRouter } from '@/app/router'
import type { BackendAccountSnapshot } from '@/core/backend'
import { AccountAvatar } from '@/features/backend/components/AccountAvatar'
import { useAuth } from '@/features/backend/hooks'
import { Button } from '@/shared/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip'
import { chainOpenChange } from '@/shared/utils/pointerLock'

function displayLabel(account: BackendAccountSnapshot): string {
  const name = account.displayName?.trim()
  return name || account.email.split('@')[0] || account.email
}

export function BackendProfileButton({ account }: { account: BackendAccountSnapshot }) {
  const { t } = useTranslation()
  const { logout } = useAuth()
  const { navigate } = useRouter()
  const [open, setOpen] = useState(false)
  const [tooltipOpen, setTooltipOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const reduceMotion = useReducedMotion()
  const tooltip = account.displayName?.trim()
    ? `${account.displayName.trim()} (${account.email})`
    : account.email
  const status = [account.verified ? t('account.verified') : t('account.unverified'), account.roles[0]]
    .filter(Boolean)
    .join(' · ')

  const close = () => setOpen(false)

  const signOut = async () => {
    setSigningOut(true)
    try {
      await logout()
      close()
      navigate('/')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={chainOpenChange((next) => {
        setOpen(next)
        if (next) setTooltipOpen(false)
      })}
    >
      <Tooltip
        open={tooltipOpen}
        onOpenChange={(next) => {
          if (!open) setTooltipOpen(next)
        }}
      >
        <TooltipTrigger asChild>
          <PopoverPrimitive.Trigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label={t('account.menuLabel', { email: account.email })}
              aria-haspopup="dialog"
              aria-expanded={open}
            >
              <AccountAvatar account={account} size="sm" showUnverified />
            </Button>
          </PopoverPrimitive.Trigger>
        </TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
      <AnimatePresence>
        {open && (
          <PopoverPrimitive.Portal forceMount>
            <PopoverPrimitive.Content
              forceMount
              asChild
              align="end"
              sideOffset={8}
              collisionPadding={8}
            >
              <motion.div
                role="dialog"
                aria-label={t('account.menuLabel', { email: account.email })}
                className="z-[100] isolate w-[min(20rem,calc(100vw-1rem))] origin-(--radix-popover-content-transform-origin) overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl outline-none"
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.97, y: -4, transition: { duration: 0.12 } }
                }
                transition={
                  reduceMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 420, damping: 32 }
                }
              >
                <div className="flex flex-col items-center gap-2 px-4 pt-4 pb-3 text-center">
                  <p className="w-full truncate text-xs text-muted-foreground">{account.email}</p>
                  <AccountAvatar account={account} size="md" showUnverified />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{displayLabel(account)}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{status}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 border-t px-3 py-3">
                  <div className="flex gap-2">
                    <Button asChild variant="outline" className="h-10 min-h-10 flex-1 justify-center">
                      <Link to="/account" onClick={close}>
                        <UserRoundIcon className="size-4" aria-hidden />
                        {t('account.viewProfile')}
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="icon" className="size-10 shrink-0">
                      <Link to="/settings" onClick={close} aria-label={t('nav.settings')}>
                        <SettingsIcon className="size-4" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 min-h-10 w-full justify-center text-destructive hover:bg-destructive/8 hover:text-destructive"
                    disabled={signingOut}
                    onClick={() => void signOut()}
                  >
                    <LogOutIcon className="size-4" aria-hidden />
                    {signingOut ? t('account.signingOut') : t('account.signOut')}
                  </Button>
                </div>
              </motion.div>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        )}
      </AnimatePresence>
    </PopoverPrimitive.Root>
  )
}
