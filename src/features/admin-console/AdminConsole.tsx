import { useState } from 'react'

import { AuthGate } from '@/features/backend/AuthGate'
import { useAuth } from '@/features/backend/hooks'
import { cn } from '@/shared/utils/cn'

import { AuditPanel } from './panels/AuditPanel'
import { HealthPanel } from './panels/HealthPanel'
import { ModulesFlagsPanel } from './panels/ModulesFlagsPanel'
import { OverviewPanel } from './panels/OverviewPanel'
import { RuntimePanel } from './panels/RuntimePanel'
import { UsersPanel } from './panels/UsersPanel'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'features', label: 'Features' },
  { id: 'runtime', label: 'Runtime config' },
  { id: 'health', label: 'Health' },
  { id: 'audit', label: 'Audit' },
] as const

type TabId = (typeof TABS)[number]['id']

export function AdminConsole() {
  const { account } = useAuth()
  const [tab, setTab] = useState<TabId>('overview')

  const isAdmin = account?.roles?.includes('admin') ?? false

  return (
    <AuthGate>
      {!isAdmin ? (
        <p className="p-6 text-sm text-muted-foreground">Administrator access is required.</p>
      ) : (
        <div className="flex h-full flex-col">
          <header className="border-b px-4 py-3">
            <h1 className="text-base font-semibold">Admin console</h1>
            <p className="text-xs text-muted-foreground">Users, modules, flags, runtime config and audit.</p>
          </header>
          <nav className="flex flex-wrap gap-1 border-b px-2 py-2">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium',
                  tab === item.id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50',
                )}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {tab === 'overview' && <OverviewPanel />}
            {tab === 'users' && <UsersPanel />}
            {tab === 'features' && <ModulesFlagsPanel />}
            {tab === 'runtime' && <RuntimePanel />}
            {tab === 'health' && <HealthPanel />}
            {tab === 'audit' && <AuditPanel />}
          </div>
        </div>
      )}
    </AuthGate>
  )
}