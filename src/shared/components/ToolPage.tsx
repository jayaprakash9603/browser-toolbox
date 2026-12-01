import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  CheckIcon,
  ExternalLinkIcon,
  InfoIcon,
  Link2Icon,
  MoreHorizontalIcon,
  PlayIcon,
  SearchIcon,
  SettingsIcon,
  Trash2Icon,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { ToolDefinition } from '@/core/registry'
import { getUserCategoryIdForTool } from '@/core/registry/userCategories'
import { Link, useRouter } from '@/app/router'
import { removeRecentTool } from '@/features/recent-tools/recentToolsService'
import { openInPanelCommandPalette } from '@/core/panel/navigationSession'
import { useWorkspaceHeaderSlot, useWorkspaceId } from '@/features/workspace/WorkspaceContext'
import { BackButton } from '@/shared/components/BackButton'
import { FavoriteButton } from '@/shared/components/FavoriteButton'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover'
import { Separator } from '@/shared/components/ui/separator'
import { useShowToolAppHeader } from '@/shared/hooks/useSettings'
import { useToolLabels } from '@/shared/hooks/useToolLabels'
import { cn } from '@/shared/utils/cn'

const ToolDemoDialog = lazy(() => import('./ToolDemoDialog'))

export type ToolPageMenuItem = {
  id: string
  label: string
  icon?: LucideIcon
  onSelect: () => void
  disabled?: boolean
}

interface ToolPageProps {
  tool: ToolDefinition
  children: ReactNode
  actions?: ReactNode
  menuItems?: ToolPageMenuItem[]
  /** Replaces the default app Settings item. Use for a tool-owned settings dialog. */
  settingsItem?: ToolPageMenuItem
  backTo?: string
  contentClassName?: string
  /** Applied to the outer tool shell (header + body). */
  surfaceClassName?: string
  headerClassName?: string
  titleClassName?: string
  iconWrapperClassName?: string
  showHeaderSeparator?: boolean
  /** Persist tool state before opening the same deep link in a new browser tab. */
  onBeforeOpenNewTab?: () => void | Promise<void>
}

export function ToolPage({
  tool,
  children,
  actions,
  menuItems,
  settingsItem,
  backTo = `/categories/${getUserCategoryIdForTool(tool)}`,
  contentClassName,
  surfaceClassName,
  headerClassName,
  titleClassName,
  iconWrapperClassName,
  showHeaderSeparator = true,
  onBeforeOpenNewTab,
}: ToolPageProps) {
  const Icon = tool.icon
  const { t } = useTranslation()
  const [demoOpen, setDemoOpen] = useState(false)
  const { name, description } = useToolLabels(tool)
  const workspaceId = useWorkspaceId()
  const headerSlot = useWorkspaceHeaderSlot()
  const inWorkspace = workspaceId !== null
  // The workspace host view (e.g. Formatter Studio's Detect page) already shows its
  // title and tabs in the workspace header, so it gets no tool header of its own.
  const isWorkspaceHostView = workspaceId === tool.id
  // Child tools in a workspace move their actions into the workspace header slot.
  const embedInWorkspaceHeader = inWorkspace && !isWorkspaceHostView && headerSlot !== null
  const { path, search } = useRouter()
  const deepLink = path === tool.route ? `${tool.route}${search}` : tool.route
  const showToolAppHeader = useShowToolAppHeader()
  const toolSearch = showToolAppHeader ? null : <ToolSearchButton />

  const copyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#${deepLink}`
    await navigator.clipboard.writeText(url)
  }

  const openNewTab = () => {
    void (async () => {
      await onBeforeOpenNewTab?.()
      const url = `${window.location.origin}${window.location.pathname}#${deepLink}`
      window.open(url, '_blank', 'noopener,noreferrer')
    })()
  }

  const info = (
    <ToolInfo
      name={name}
      description={description}
      category={t(`categories.${tool.category}.name`, { defaultValue: tool.category })}
      icon={<Icon className="size-4 text-primary" aria-hidden />}
      onCopyLink={copyLink}
      onOpenNewTab={openNewTab}
      onWatchDemo={() => setDemoOpen(true)}
    />
  )

  const SettingsActionIcon = settingsItem?.icon ?? SettingsIcon

  const toolbar = (
    <>
      {actions}
      {toolSearch}
      {info}
      <FavoriteButton toolId={tool.id} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('nav.moreOptions')}
            title={t('tool.actionsHint')}
          >
            <MoreHorizontalIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[12.5rem]"
        >
          {menuItems && menuItems.length > 0 && (
            <>
              {menuItems.map((item) => {
                const Icon = item.icon
                return (
                  <DropdownMenuItem
                    key={item.id}
                    disabled={item.disabled}
                    onSelect={item.onSelect}
                  >
                    {Icon ? <Icon className="size-4" aria-hidden /> : null}
                    {item.label}
                  </DropdownMenuItem>
                )
              })}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem
            onSelect={() => setDemoOpen(true)}
            className="min-h-12 gap-3 text-primary"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10">
              <PlayIcon className="size-4" aria-hidden />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold">{t('tool.watchDemo')}</span>
              <span className="text-[11px] text-muted-foreground">{t('tool.demoMenuHint')}</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void copyLink()}>
            <Link2Icon className="size-4" />
            {t('tool.copyLink')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={openNewTab}>
            <Link2Icon className="size-4" />
            {t('tool.openNewTab')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void removeRecentTool(tool.id)}>
            <Trash2Icon className="size-4" />
            {t('tool.removeFromRecent')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {settingsItem ? (
            <DropdownMenuItem disabled={settingsItem.disabled} onSelect={settingsItem.onSelect}>
              <SettingsActionIcon className="size-4" aria-hidden />
              {settingsItem.label}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem asChild>
              <Link to="/settings" className="flex items-center gap-2">
                <SettingsIcon className="size-4" />
                {t('nav.settings')}
              </Link>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )

  const body = (
    <>
      <div
        className={cn(
          'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain px-[var(--density-page-pad)] pb-[var(--density-page-pad)]',
          inWorkspace ? 'pt-2' : 'pt-[var(--density-page-pad)]',
          contentClassName,
        )}
      >
        {children}
      </div>
      {demoOpen && (
        <Suspense
          fallback={
            <p role="status" className="p-3 text-xs text-muted-foreground">
              {t('nav.loading')}
            </p>
          }
        >
          <ToolDemoDialog key={tool.id} tool={tool} onOpenChange={setDemoOpen} />
        </Suspense>
      )}
    </>
  )

  if (isWorkspaceHostView) {
    return (
      <div className="flex h-full flex-col">
        {headerSlot &&
          createPortal(
            <div className="flex shrink-0 items-center gap-1">
              {toolbar}
            </div>,
            headerSlot,
          )}
        {body}
      </div>
    )
  }

  if (embedInWorkspaceHeader) {
    return (
      <div className="flex h-full flex-col">
        {createPortal(
          <div className="flex shrink-0 items-center gap-1">
            {toolbar}
          </div>,
          headerSlot,
        )}
        {body}
      </div>
    )
  }

  return (
    <div className={cn('flex h-full flex-col', surfaceClassName)}>
      <header
        className={cn(
          'sticky top-0 z-10 flex shrink-0 items-center gap-2.5 bg-background/85 px-4 py-2.5 backdrop-blur-md',
          headerClassName,
        )}
      >
        {!inWorkspace && <BackButton to={backTo} className="shrink-0" />}
        {!inWorkspace && (
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 shadow-sm',
              iconWrapperClassName,
            )}
          >
            <Icon className="size-4 text-primary" aria-hidden />
          </div>
        )}
        <div className="min-w-0 flex-1">
          {inWorkspace ? (
            <h2 className={cn('truncate text-sm font-semibold tracking-tight', titleClassName)}>{name}</h2>
          ) : (
            <h1 className={cn('truncate text-[15px] font-semibold tracking-tight', titleClassName)}>{name}</h1>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">{toolbar}</div>
      </header>
      {showHeaderSeparator ? <Separator /> : null}
      {body}
    </div>
  )
}

function ToolSearchButton() {
  const { t } = useTranslation()
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      className="shrink-0 text-muted-foreground hover:text-foreground"
      aria-label={t('nav.openCommandPalette')}
      aria-keyshortcuts="Control+K Meta+K"
      title={t('nav.commandPalette')}
      onClick={() => openInPanelCommandPalette()}
    >
      <SearchIcon />
    </Button>
  )
}

function ToolInfo({
  name,
  description,
  category,
  icon,
  onCopyLink,
  onOpenNewTab,
  onWatchDemo,
}: {
  name: string
  description: string
  category: string
  icon: ReactNode
  onCopyLink: () => Promise<void>
  onOpenNewTab: () => void
  onWatchDemo: () => void
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          className="shrink-0 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
          aria-label={t('tool.about', { name })}
          title={t('tool.about', { name })}
        >
          <InfoIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-start gap-3 p-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10">
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-5">{name}</p>
            <Badge variant="secondary" className="mt-1">
              {category}
            </Badge>
          </div>
        </div>
        <p className="px-3 pb-3 text-xs leading-relaxed text-muted-foreground">{description}</p>
        <Separator />
        <div className="flex flex-col p-1">
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 justify-start text-primary"
            onClick={onWatchDemo}
          >
            <PlayIcon aria-hidden />
            {t('tool.watchDemo')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={() => void onCopyLink().then(() => setCopied(true))}
          >
            {copied ? <CheckIcon className="text-primary" /> : <Link2Icon />}
            {copied ? t('tool.linkCopied') : t('tool.copyLink')}
          </Button>
          <Button variant="ghost" size="sm" className="justify-start" onClick={onOpenNewTab}>
            <ExternalLinkIcon />
            {t('tool.openNewTab')}
          </Button>
        </div>
        <span role="status" className="sr-only">
          {copied ? t('tool.linkCopied') : ''}
        </span>
      </PopoverContent>
    </Popover>
  )
}
