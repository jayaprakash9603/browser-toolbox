/**
 * Types for toolbox files that import `@msim`. Runtime still bundles overlay/vendor via Vite.
 * Vendor source is typechecked in tsconfig.msim.json so app `@/` stays `src/`.
 */

declare module '@msim/background/bridge' {
  export function allowedCaller(sender: chrome.runtime.MessageSender): Promise<boolean>
  export type BridgeDispatch = { handled: true; response?: unknown } | { handled: false }
  export function handleWorkerMessage(
    raw: unknown,
    sender: chrome.runtime.MessageSender,
  ): Promise<BridgeDispatch>
}

declare module '@msim/shared/inline' {
  export function hostAllowed(host: string, hosts: readonly string[]): boolean
}

declare module '@msim/shared/messages' {
  export type FullTabMessage = { __msimFull: 'open'; consented: true }
  export function readRequest(raw: unknown): {
    type: string
    url?: string
    tabId?: number
  } | null
}

declare module '@msim/storage/simulator-store' {
  export function readSettings(): Promise<{
    inline: { enabled: boolean; hosts: string[] }
  }>
  export function saveSettings(settings: {
    inline: { enabled: boolean; hosts: string[] }
  }): Promise<void>
}

declare module '@msim/offscreen/main'

declare module '@msim/styles/globals.css'

declare module '@msim/inline/Themed' {
  import type { ReactNode } from 'react'
  export function Themed(props: {
    theme: 'light' | 'dark' | 'system'
    className?: string
    children: ReactNode
  }): React.ReactElement
}

declare module '@msim/components/ui/portal-container' {
  import type { ReactNode } from 'react'
  export function PortalContainerProvider(props: {
    container: HTMLElement
    children: ReactNode
  }): React.ReactElement
}

declare module '@msim/components/ui/button' {
  import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
  export function Button(
    props: ButtonHTMLAttributes<HTMLButtonElement> & {
      variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'twoTone' | 'plain' | 'primaryPlain'
      size?: 'default' | 'sm' | 'lg' | 'icon' | 'icon-sm' | 'icon-lg'
      asChild?: boolean
      children?: ReactNode
      ref?: Ref<HTMLButtonElement>
    },
  ): React.ReactElement
}

declare module '@msim/components/ui/input' {
  import type { InputHTMLAttributes, Ref } from 'react'
  export function Input(props: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }): React.ReactElement
}

declare module '@msim/components/ui/textarea' {
  import type { Ref, TextareaHTMLAttributes } from 'react'
  export function Textarea(
    props: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> },
  ): React.ReactElement
}

declare module '@msim/components/ui/switch' {
  import type { ComponentProps } from 'react'
  export function Switch(
    props: ComponentProps<'button'> & { checked?: boolean; onCheckedChange?: (checked: boolean) => void; size?: 'default' | 'sm' },
  ): React.ReactElement
}

declare module '@msim/components/ui/empty' {
  import type { HTMLAttributes, ReactNode } from 'react'
  export function Empty(props: HTMLAttributes<HTMLDivElement>): React.ReactElement
  export function EmptyHeader(props: HTMLAttributes<HTMLDivElement>): React.ReactElement
  export function EmptyMedia(
    props: HTMLAttributes<HTMLDivElement> & { variant?: 'default' | 'icon' },
  ): React.ReactElement
  export function EmptyTitle(props: HTMLAttributes<HTMLDivElement>): React.ReactElement
  export function EmptyDescription(props: HTMLAttributes<HTMLParagraphElement>): React.ReactElement
  export function EmptyContent(props: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }): React.ReactElement
}

declare module '@msim/components/app/ToggleRow' {
  import type { ReactNode } from 'react'
  import type { LucideIcon } from 'lucide-react'
  export function ToggleRow(props: {
    id: string
    label: string
    hint?: ReactNode
    icon?: LucideIcon
    checked: boolean
    disabled?: boolean
    onChange: (value: boolean) => void
  }): React.ReactElement
}

declare module '@msim/components/app/Section' {
  import type { ReactNode } from 'react'
  export const PANEL_INPUT_CLASS: string
  export function Section(props: {
    title?: string
    description?: string
    action?: ReactNode
    children: ReactNode
    className?: string
  }): React.ReactElement
  export function Panel(props: { children: ReactNode; className?: string }): React.ReactElement
  export function PanelField(props: {
    label: string
    htmlFor: string
    error?: string
    children: ReactNode
  }): React.ReactElement
}

declare module '@msim/simulator/components/SelectField' {
  export function SelectField(props: {
    id: string
    label: string
    value: string
    onValueChange: (value: string) => void
    options: [string, string][]
    hint?: string
    disabled?: boolean
  }): React.ReactElement
}

declare module '@msim/simulator/components/ConfirmDialog' {
  export function ConfirmDialog(props: {
    open: boolean
    title: string
    description: string
    confirmLabel: string
    onConfirm: () => void
    onCancel: () => void
  }): React.ReactElement
}
