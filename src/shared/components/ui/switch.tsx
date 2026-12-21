import * as React from 'react'
import * as SwitchPrimitive from '@radix-ui/react-switch'

import { cn } from '@/shared/utils/cn'

interface SwitchProps extends React.ComponentProps<typeof SwitchPrimitive.Root> {
  onLabel?: string
  offLabel?: string
  showLabel?: boolean
}

function Switch({
  className,
  onLabel = 'ON',
  offLabel = 'OFF',
  showLabel = true,
  ...props
}: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'group peer relative inline-flex h-5 w-12 shrink-0 cursor-pointer sm:h-6 sm:w-16 items-center rounded-full bg-[#e5e7eb] outline-none transition-colors duration-500 ease-in-out focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[#d1fae5] dark:bg-[#2b3035] dark:data-[state=checked]:bg-[#173d2a]',
        className,
      )}
      {...props}
    >
      {showLabel ? (
        <>
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[9px] font-semibold sm:left-2.5 sm:text-[10px] tracking-wide text-zinc-500 uppercase opacity-0 transition-opacity duration-500 ease-in-out group-data-[state=checked]:opacity-100 dark:text-zinc-400"
          >
            {onLabel}
          </span>
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[9px] font-semibold sm:right-2.5 sm:text-[10px] tracking-wide text-zinc-500 uppercase opacity-100 transition-opacity duration-500 ease-in-out group-data-[state=checked]:opacity-0 dark:text-zinc-400"
          >
            {offLabel}
          </span>
        </>
      ) : null}
      <SwitchPrimitive.Thumb className="pointer-events-none block size-4 translate-x-0.5 rounded-full bg-[#e8453c] transition-[transform,background-color] duration-500 ease-in-out sm:size-5 data-[state=checked]:translate-x-7 data-[state=checked]:bg-[#22a861] sm:data-[state=checked]:translate-x-10" />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
