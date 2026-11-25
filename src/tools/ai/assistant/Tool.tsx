import { AuthGate } from '@/features/backend/AuthGate'
import { ChatWorkspace } from '@/features/ai-chat/ChatWorkspace'
import { toolRegistry } from '@/core/registry'
import { ToolPage } from '@/shared/components/ToolPage'

const TOOL_ID = 'ai.assistant'

export default function AiAssistantTool() {
  const tool = toolRegistry.getRegistered(TOOL_ID)
  if (!tool) return null

  return (
    <AuthGate>
        <ToolPage tool={tool} contentClassName="flex min-h-0 flex-col overflow-hidden p-0">
        <ChatWorkspace />
      </ToolPage>
    </AuthGate>
  )
}