import { defineFeature } from '@/core/features/contribution'
import { aiTools } from '@/modules/ai/registry'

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