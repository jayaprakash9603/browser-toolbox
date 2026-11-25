import { ShieldIcon } from 'lucide-react'

import { defineFeature } from '@/core/features/contribution'
import { defineTool } from '@/core/registry'

const adminConsole = defineTool({
  id: 'admin.console',
  name: 'Admin console',
  description: 'Manage users, modules, feature flags, runtime configuration and audit.',
  category: 'productivity',
  icon: ShieldIcon,
  keywords: ['admin', 'users', 'audit', 'backend', 'runtime', 'flags'],
  route: '/admin',
  capabilities: ['SIDE_PANEL'],
  requires: { backend: true, auth: 'authenticated', capability: 'admin.health' },
  loader: () => import('@/tools/admin/console/Tool'),
})

export default defineFeature({
  id: 'admin',
  version: '1',
  requires: { backend: true, auth: 'authenticated' },
  tools: [adminConsole],
})