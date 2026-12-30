import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { cn } from '@/shared/utils/cn'

export interface MindMapSelectOption {
  value: string
  label: string
}

/**
 * Dropdown for the mind map UI, built on the shared shadcn Select so it uses the simulator tokens
 * (popover surface, accent focus ring, check mark) instead of the browser's native list.
 */
export function MindMapSelect({
  id,
  ariaLabel,
  value,
  options,
  disabled,
  onValueChange,
  triggerClassName,
  size = 'default',
}: {
  id?: string
  ariaLabel?: string
  value: string
  options: readonly MindMapSelectOption[]
  disabled?: boolean
  onValueChange: (value: string) => void
  triggerClassName?: string
  size?: 'default' | 'sm'
}) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        size={size}
        className={cn('min-w-28', triggerClassName)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
