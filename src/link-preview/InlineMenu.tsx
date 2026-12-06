import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckIcon } from 'lucide-react'

import { Button } from '@/shared/components/ui/button'

/**
 * A popover that lives inside the card's own page. Radix portals would open outside the card's
 * iframe and get clipped, so the menu is positioned within the card instead.
 */
export function InlineMenu({
  label,
  icon,
  placement = 'bottom-end',
  width = 'w-60',
  onOpenChange,
  children,
}: {
  label: string
  icon: ReactNode
  placement?: 'bottom-end' | 'left-start'
  width?: string
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    onOpenChange?.(open)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    // Capture on window runs before the card's own Escape handler, so Escape closes the menu first.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      setOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const position = placement === 'left-start' ? 'top-0 right-full mr-2' : 'top-full right-0 mt-1.5'

  return (
    <div ref={ref} className="relative shrink-0">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {icon}
      </Button>
      {open && (
        <div
          role="menu"
          onClick={() => setOpen(false)}
          className={`bg-popover text-popover-foreground border-border absolute z-50 max-h-[60dvh] overflow-auto rounded-xl border p-1.5 shadow-xl ${position} ${width}`}
        >
          {children}
        </div>
      )}
    </div>
  )
}

export function MenuItem({
  icon,
  disabled,
  checked,
  onSelect,
  children,
}: {
  icon: ReactNode
  disabled?: boolean
  checked?: boolean
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0"
    >
      <span className="text-muted-foreground flex size-4 items-center justify-center">{icon}</span>
      <span className="flex-1 truncate">{children}</span>
      {checked && <CheckIcon className="text-primary size-4 shrink-0" />}
    </button>
  )
}

export function MenuSeparator() {
  return <div role="separator" className="bg-border my-1 h-px" />
}
