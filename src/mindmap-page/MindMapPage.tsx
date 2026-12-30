import { useEffect, useState } from 'react'

import { mindMapPageUrl, resolveOpenMapId } from '@/core/mindmap/page'
import { MindMapEditor } from '@/tools/productivity/mind-map/MindMapEditor'

/** Full-tab page for one mind map. Resolves which map to open, then hands it to the editor. */
export function MindMapPage({ initialId }: { initialId: string | null }) {
  const [mapId, setMapId] = useState<string | null>(null)
  // Read once at mount: the topic link applies to the page that was opened, not to later navigation.
  const [initialTopicId] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('topic'),
  )

  useEffect(() => {
    let cancelled = false
    void resolveOpenMapId(initialId).then((id) => {
      if (cancelled) return
      if (id !== initialId) {
        window.history.replaceState({}, document.title, mindMapPageUrl(id))
      }
      setMapId(id)
    })
    return () => {
      cancelled = true
    }
  }, [initialId])

  return (
    <div className="mindmap-simulator flex h-screen min-h-0 flex-col bg-background text-foreground">
      <main className="min-h-0 flex-1">
        {mapId ? <MindMapEditor key={mapId} mapId={mapId} initialTopicId={initialTopicId} /> : null}
      </main>
    </div>
  )
}
