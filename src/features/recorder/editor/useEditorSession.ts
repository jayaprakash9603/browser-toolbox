import { useCallback, useEffect, useRef, useState } from 'react'

import type { ComposeSources } from '@/core/recorder/editor/compose'
import {
  addAsset,
  addAssetToTimeline,
  createDefaultProject,
  createHistory,
  createId,
  kindFromFile,
  probeMediaFile,
  projectDuration,
  pushHistory,
  redoHistory,
  undoHistory,
  type EditorAsset,
  type EditorHistory,
  type EditorProject,
} from '@/core/recorder/editor'
import { getRecordingBlob, getEditorAsset, getEditorProject, listEditorAssets, saveEditorAsset, saveEditorProject } from '@/core/recorder/store'
import type { RecordingMeta } from '@/core/recorder/types'
import { computeWaveform } from '@/core/recorder/editor/waveform'

export function useEditorSession(recording: RecordingMeta) {
  const [history, setHistory] = useState<EditorHistory>(() => createHistory(createDefaultProject(recording)))
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [waveforms, setWaveforms] = useState<Record<string, number[]>>({})
  const [loadedForId, setLoadedForId] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const videos = useRef(new Map<string, HTMLVideoElement>())
  const images = useRef(new Map<string, HTMLImageElement>())
  const blobCache = useRef(new Map<string, Blob>())
  const urlRef = useRef<Record<string, string>>({})
  const audioCtx = useRef<AudioContext | null>(null)
  const mixDest = useRef<MediaStreamAudioDestinationNode | null>(null)
  const gains = useRef(new Map<string, GainNode>())

  const project = history.present

  const revokeAll = () => {
    for (const url of Object.values(urlRef.current)) URL.revokeObjectURL(url)
    urlRef.current = {}
  }

  const rememberUrl = (id: string, url: string) => {
    const previous = urlRef.current[id]
    if (previous && previous !== url) URL.revokeObjectURL(previous)
    urlRef.current = { ...urlRef.current, [id]: url }
    setUrls({ ...urlRef.current })
  }

  useEffect(() => {
    let cancelled = false
    const blobs = blobCache.current
    const videoEls = videos.current
    const imageEls = images.current
    const gainNodes = gains.current
    void (async () => {
      try {
        const blob = await getRecordingBlob(recording.id, recording.mimeType)
        if (cancelled) return
        blobs.set('primary', blob)
        rememberUrl('primary', URL.createObjectURL(blob))
        const saved = await getEditorProject(recording.id)
        const imported = await listEditorAssets(recording.id)
        if (cancelled) return
        for (const asset of imported) {
          blobs.set(asset.id, asset.blob)
          rememberUrl(asset.id, URL.createObjectURL(asset.blob))
        }
        const next = saved ?? createDefaultProject(recording)
        setHistory(createHistory(next))
        setDirty(false)
        setLoadedForId(recording.id)
        setError('')
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      }
    })()
    return () => {
      cancelled = true
      revokeAll()
      blobs.clear()
      videoEls.clear()
      imageEls.clear()
      gainNodes.clear()
      void audioCtx.current?.close().catch(() => undefined)
      audioCtx.current = null
      mixDest.current = null
    }
  }, [recording])

  const commit = useCallback((next: EditorProject) => {
    setHistory((current) => pushHistory(current, next))
    setDirty(true)
  }, [])

  const replaceSilent = useCallback((next: EditorProject) => {
    setHistory((current) => ({ ...current, present: next }))
    setDirty(true)
  }, [])

  const undo = useCallback(() => setHistory((current) => undoHistory(current)), [])
  const redo = useCallback(() => setHistory((current) => redoHistory(current)), [])

  const save = useCallback(async () => {
    await saveEditorProject(history.present)
    setDirty(false)
  }, [history.present])

  const importFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files)
      let next = project
      for (const file of list) {
        try {
          const probed = await probeMediaFile(file)
          const asset: EditorAsset = {
            id: createId(),
            name: file.name,
            kind: kindFromFile(file),
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            durationMs: probed.durationMs,
            width: probed.width,
            height: probed.height,
            createdAt: Date.now(),
          }
          await saveEditorAsset(recording.id, asset, file)
          blobCache.current.set(asset.id, file)
          rememberUrl(asset.id, URL.createObjectURL(file))
          next = addAssetToTimeline(addAsset(next, asset), asset.id, projectDuration(next))
        } catch (err) {
          setError(err instanceof Error ? err.message : `Could not import ${file.name}`)
        }
      }
      if (next !== project) commit(next)
    },
    [commit, project, recording.id],
  )

  const importLibraryRecording = useCallback(
    async (item: RecordingMeta) => {
      const blob = await getRecordingBlob(item.id, item.mimeType)
      const asset: EditorAsset = {
        id: createId(),
        name: item.name,
        kind: 'video',
        mimeType: item.mimeType,
        size: item.size,
        durationMs: item.durationMs,
        width: item.width,
        height: item.height,
        recordingId: item.id,
        createdAt: Date.now(),
      }
      blobCache.current.set(asset.id, blob)
      rememberUrl(asset.id, URL.createObjectURL(blob))
      commit(addAssetToTimeline(addAsset(project, asset), asset.id, projectDuration(project)))
    },
    [commit, project],
  )

  const getSources = useCallback(
    (): ComposeSources => ({ videos: videos.current, images: images.current, captions: recording.captions }),
    [recording.captions],
  )

  const bindVideo = useCallback((assetId: string, el: HTMLVideoElement | null) => {
    if (!el) {
      videos.current.delete(assetId)
      return
    }
    videos.current.set(assetId, el)
    el.muted = false
    el.volume = 1
    if (gains.current.has(assetId)) return
    try {
      audioCtx.current ??= new AudioContext()
      mixDest.current ??= audioCtx.current.createMediaStreamDestination()
      const source = audioCtx.current.createMediaElementSource(el)
      const gain = audioCtx.current.createGain()
      gain.gain.value = 0
      source.connect(gain)
      gain.connect(audioCtx.current.destination)
      gain.connect(mixDest.current)
      gains.current.set(assetId, gain)
    } catch {
      // Already connected in this session.
    }
  }, [])

  const setClipGain = useCallback((assetId: string, value: number) => {
    const gain = gains.current.get(assetId)
    if (gain) gain.gain.value = value
  }, [])

  const bindImage = useCallback((assetId: string, el: HTMLImageElement | null) => {
    if (!el) {
      images.current.delete(assetId)
      return
    }
    images.current.set(assetId, el)
  }, [])

  useEffect(() => {
    let cancelled = false
    const audioAssets = project.assets.filter((asset) => asset.kind === 'audio' || asset.kind === 'video')
    void Promise.all(
      audioAssets.map(async (asset) => {
        const blob = blobCache.current.get(asset.id)
        if (!blob || waveforms[asset.id]) return
        const peaks = await computeWaveform(blob)
        if (!cancelled) setWaveforms((current) => ({ ...current, [asset.id]: peaks }))
      }),
    )
    return () => {
      cancelled = true
    }
  }, [project.assets, waveforms])

  const getAssetBlob = useCallback(async (assetId: string): Promise<Blob | undefined> => {
    if (blobCache.current.has(assetId)) return blobCache.current.get(assetId)
    if (assetId === 'primary') return blobCache.current.get('primary')
    const row = await getEditorAsset(assetId)
    if (row) {
      blobCache.current.set(assetId, row.blob)
      return row.blob
    }
    return undefined
  }, [])

  return {
    project,
    history,
    urls,
    waveforms,
    dirty,
    ready: loadedForId === recording.id,
    error,
    setError,
    getSources,
    commit,
    replaceSilent,
    undo,
    redo,
    save,
    importFiles,
    importLibraryRecording,
    bindVideo,
    bindImage,
    setClipGain,
    getMixStream: () => mixDest.current?.stream,
    getAssetBlob,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    durationMs: projectDuration(project),
  }
}
