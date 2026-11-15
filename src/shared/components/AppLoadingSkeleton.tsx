import type { CSSProperties } from 'react'

import { cn } from '@/shared/utils/cn'

import '@/app/pages/home/home-shortcuts.css'

export type AppLoadingSkeletonVariant = 'home' | 'collection' | 'category' | 'settings' | 'tool'

interface AppLoadingSkeletonProps {
  variant: AppLoadingSkeletonVariant
  label: string
}

const QUICK_TILE_COLORS = ['var(--tile-1)', 'var(--tile-2)', 'var(--tile-3)', 'var(--tile-4)'] as const

export function AppLoadingSkeleton({ variant, label }: AppLoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={cn(
        'h-full overflow-y-auto',
        variant === 'home'
          ? 'scrollbar-styled overflow-x-clip px-3 pb-6 @[360px]:px-4'
          : 'p-4',
      )}
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        {variant === 'settings' ? (
          <SettingsSkeleton />
        ) : variant === 'tool' ? (
          <ToolSkeleton />
        ) : variant === 'home' ? (
          <HomeSkeleton />
        ) : (
          <LibrarySkeleton variant={variant} />
        )}
      </div>
    </div>
  )
}

export function HomeRecentSkeleton() {
  return (
    <section className="mb-[var(--density-section-gap)]" data-home-skeleton-recent>
      <SectionLabelSkeleton action />
      <div className="home-recent-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="home-recent-link pointer-events-none">
            <span className="home-recent-icon" />
            <span className="min-w-0 flex-1 space-y-1">
              <SkeletonBlock className="h-3 w-28 max-w-full" />
              <SkeletonBlock className="h-2.5 w-20 max-w-[70%]" />
            </span>
            <SkeletonBlock className="h-2.5 w-10" />
          </div>
        ))}
      </div>
    </section>
  )
}

export function HomeFavoritesSkeleton() {
  return (
    <section className="mb-[var(--density-section-gap)]" data-home-skeleton-favorites>
      <SectionLabelSkeleton />
      <div className="flex items-center gap-2.5 rounded-2xl border border-dashed bg-muted/30 px-3 py-2.5">
        <SkeletonBlock className="size-4 rounded-full" />
        <SkeletonBlock className="h-2.5 w-48 max-w-[70%]" />
      </div>
    </section>
  )
}

function HomeSkeleton() {
  return (
    <div data-home-skeleton className="mx-auto max-w-3xl pt-3">
      <section
        className="relative mb-[var(--density-section-gap)] overflow-hidden rounded-2xl border px-3 pt-2.5 pb-2 shadow-[var(--shadow-card)]"
        style={{
          background:
            'linear-gradient(135deg, color-mix(in srgb, var(--hero-from) 16%, var(--card)) 0%, color-mix(in srgb, var(--hero-to) 8%, var(--card)) 55%, var(--card) 100%)',
        }}
      >
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5">
          <span
            className="flex size-9 shrink-0 rounded-xl"
            style={{ background: 'linear-gradient(135deg, var(--hero-from), var(--hero-to))' }}
          />
          <SkeletonBlock className="h-4 w-36 max-w-full" />
          <div className="flex items-center gap-2 rounded-2xl border bg-background/50 py-1 ps-2 pe-2 shadow-sm">
            <SkeletonBlock className="hidden size-10 rounded-full @[360px]:block" />
            <span className="flex flex-col items-end gap-1">
              <SkeletonBlock className="h-3.5 w-16" />
              <SkeletonBlock className="h-2 w-20" />
            </span>
          </div>
        </div>
      </section>

      <section className="mb-[var(--density-section-gap)]">
        <SectionLabelSkeleton />
        <div data-home-skeleton-quick className="home-quick-grid">
          {QUICK_TILE_COLORS.map((color) => (
            <div
              key={color}
              className="home-quick-link pointer-events-none"
              style={{ '--shortcut-accent': color } as CSSProperties}
            >
              <span className="home-quick-icon" />
              <SkeletonBlock className="h-2.5 w-16" />
            </div>
          ))}
        </div>
      </section>

      <HomeRecentSkeleton />
      <HomeFavoritesSkeleton />
    </div>
  )
}

function SectionLabelSkeleton({ action = false }: { action?: boolean }) {
  return (
    <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <SkeletonBlock className="size-3.5 rounded-sm" />
        <SkeletonBlock className="h-2.5 w-24" />
      </div>
      {action ? <SkeletonBlock className="h-2.5 w-12" /> : null}
    </div>
  )
}

function LibrarySkeleton({ variant }: { variant: 'collection' | 'category' }) {
  const isCategory = variant === 'category'

  return (
    <div>
      <div className="mb-4 flex items-center gap-2.5">
        <SkeletonBlock className="h-7 w-14" />
        {isCategory && <SkeletonBlock className="size-8 rounded-md" />}
        <div className="space-y-2">
          <SkeletonBlock className="h-3.5 w-32" />
          {isCategory && <SkeletonBlock className="h-3 w-48 max-w-full" />}
        </div>
      </div>
      {isCategory && <SearchSkeleton />}
      <ToolGridSkeleton count={4} />
    </div>
  )
}

function ToolGridSkeleton({ count }: { count: number }) {
  return (
    <div data-skeleton-grid className="grid grid-cols-1 gap-2 @[360px]:grid-cols-2 @[560px]:grid-cols-3">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="min-h-[91px] rounded-lg border bg-card p-3">
          <div className="mb-2 flex items-center gap-2">
            <SkeletonBlock className="size-7 rounded-md" />
            <SkeletonBlock className="h-3 w-28 max-w-[65%]" />
          </div>
          <SkeletonBlock className="mb-1.5 h-2.5 w-full" />
          <SkeletonBlock className="h-2.5 w-3/4" />
        </div>
      ))}
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div>
      <SkeletonBlock className="mb-4 h-7 w-14" />
      <SkeletonBlock className="mb-2 h-4 w-28" />
      <SkeletonBlock className="mb-5 h-3 w-52 max-w-full" />
      <SettingsRowSkeleton />
      <SettingsRowSkeleton />
      <SkeletonBlock className="my-4 h-px w-full" />
      <SkeletonBlock className="mb-3 h-3 w-24" />
      <SkeletonBlock className="mb-3 h-10 w-full rounded-md" />
      <SettingsRowSkeleton />
      <SettingsRowSkeleton />
      <SkeletonBlock className="my-4 h-px w-full" />
      <SkeletonBlock className="mb-3 h-3 w-20" />
      <div className="space-y-2">
        <SkeletonBlock className="h-8 w-full rounded-md" />
        <SkeletonBlock className="h-8 w-full rounded-md" />
        <SkeletonBlock className="h-8 w-full rounded-md" />
      </div>
    </div>
  )
}

function SettingsRowSkeleton() {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <SkeletonBlock className="h-3 w-28" />
        <SkeletonBlock className="h-2.5 w-44 max-w-full" />
      </div>
      <SkeletonBlock className="h-7 w-24 shrink-0 rounded-md" />
    </div>
  )
}

function ToolSkeleton() {
  return (
    <div className="-m-4 flex min-h-full flex-col">
      <div className="flex items-start gap-2.5 px-4 pt-3 pb-3">
        <SkeletonBlock className="mt-1 h-7 w-14 shrink-0" />
        <SkeletonBlock className="mt-0.5 size-8 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonBlock className="h-3.5 w-32" />
          <SkeletonBlock className="h-3 w-56 max-w-full" />
        </div>
        <SkeletonBlock className="size-8 shrink-0 rounded-md" />
      </div>
      <div className="border-t p-4">
        <div className="mb-4 flex gap-2">
          <SkeletonBlock className="h-8 w-24 rounded-md" />
          <SkeletonBlock className="h-8 w-24 rounded-md" />
        </div>
        <SkeletonBlock className="mb-3 h-3 w-28" />
        <SkeletonBlock className="mb-4 h-9 w-full rounded-md" />
        <SkeletonBlock className="mb-2 h-3 w-20" />
        <SkeletonBlock className="mb-4 h-32 w-full rounded-md" />
        <SkeletonBlock className="mb-5 h-8 w-28 rounded-md" />
        <SkeletonBlock className="mb-2 h-3 w-24" />
        <SkeletonBlock className="h-28 w-full rounded-md" />
      </div>
    </div>
  )
}

function SearchSkeleton() {
  return (
    <div className="mb-4 flex h-8 items-center gap-2 rounded-md border px-2.5">
      <SkeletonBlock className="size-3.5 rounded-full" />
      <SkeletonBlock className="h-2.5 w-36" />
    </div>
  )
}

function SkeletonBlock({ className }: { className?: string }) {
  return <span className={cn('block animate-pulse rounded-sm bg-muted motion-reduce:animate-none', className)} />
}
