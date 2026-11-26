import { SparklesIcon } from 'lucide-react'

import { defineFeature } from '@/core/features/contribution'
import { defineTool } from '@/core/registry'

const aiTools = [
  defineTool({
    id: 'ai.assistant',
    name: 'AI Assistant',
    description: 'Chat inside Job Assistant, backed by your local API.',
    category: 'ai',
    icon: SparklesIcon,
    keywords: ['ai', 'assistant', 'chat', 'llm', 'backend', 'job assistant'],
    route: '/career/job-assistant?tab=assistant',
    capabilities: ['SIDE_PANEL'],
    requires: { backend: true, featureFlag: 'chat.conversations' },
    status: 'active',
    loader: () => import('./Tool'),
  }),
]

export default defineFeature({
  id: 'ai_assistant',
  version: '1',
  requires: { backend: true, auth: 'authenticated' },
  features: ['conversations'],
  tools: aiTools.map((tool) => ({
    ...tool,
    requires: { ...tool.requires, featureFlag: 'chat.conversations' },
    status: 'active',
  })),
})