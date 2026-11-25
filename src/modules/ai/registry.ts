import { SparklesIcon } from 'lucide-react'

import { defineTool } from '@/core/registry'

export const aiTools = [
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
    loader: () => import('@/tools/ai/assistant/Tool'),
  }),
]