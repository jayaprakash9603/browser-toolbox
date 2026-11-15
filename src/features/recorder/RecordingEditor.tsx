import type { RecordingMeta } from '@/core/recorder/types'

import { VideoEditorWorkspace } from './editor/VideoEditorWorkspace'

interface RecordingEditorProps {
  recording: RecordingMeta | null
  onClose: () => void
}

export function RecordingEditor({ recording, onClose }: RecordingEditorProps) {
  if (!recording) return null
  return <VideoEditorWorkspace recording={recording} onClose={onClose} />
}
