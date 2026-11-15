import { describe, expect, it } from 'vitest'

import {
  UNKNOWN_META,
  addAsset,
  addAssetToTimeline,
  addBlurKeyframe,
  addBlurRegion,
  addTextClip,
  addZoomSegment,
  audioGainForClip,
  blurRectAt,
  centerCrop,
  clipDetails,
  createDefaultProject,
  createHistory,
  cropForAspect,
  deleteClip,
  detailsFromAsset,
  detachAudio,
  downsamplePeaks,
  duplicateClip,
  fadeGain,
  kindFromFile,
  moveClip,
  outputSize,
  projectDetails,
  projectDuration,
  pushHistory,
  redoHistory,
  removeAsset,
  resetCrop,
  rotateProject,
  setCropAspect,
  splitClip,
  textAnim,
  trimClip,
  undoHistory,
  zoomAt,
  type EditorAsset,
  type EditorProject,
} from '@/core/recorder/editor'
import type { RecordingMeta } from '@/core/recorder/types'

function recording(partial: Partial<RecordingMeta> = {}): RecordingMeta {
  return {
    id: 'rec-1',
    name: 'Demo',
    mimeType: 'video/webm',
    source: 'tab',
    createdAt: 1,
    durationMs: 10_000,
    size: 2048,
    width: 1920,
    height: 1080,
    fps: 30,
    ...partial,
  }
}

function asset(partial: Partial<EditorAsset> & Pick<EditorAsset, 'id' | 'kind'>): EditorAsset {
  return {
    name: partial.name ?? partial.id,
    mimeType: partial.mimeType ?? 'video/webm',
    size: partial.size ?? 100,
    createdAt: 1,
    ...partial,
  }
}

describe('editor project model', () => {
  it('creates a non-destructive project from the original recording', () => {
    const project = createDefaultProject(recording())
    expect(project.recordingId).toBe('rec-1')
    expect(project.assets[0].recordingId).toBe('rec-1')
    expect(project.clips).toHaveLength(1)
    expect(project.clips[0].kind).toBe('video')
    expect(project.clips[0].audioLinked).toBe(true)
    expect(projectDuration(project)).toBe(10_000)
  })

  it('splits, trims, moves, duplicates and deletes clips on one timeline', () => {
    let project = createDefaultProject(recording())
    project = splitClip(project, 'clip-video-primary', 4000)
    expect(project.clips).toHaveLength(2)
    expect(project.clips[0].endMs).toBe(4000)
    expect(project.clips[1].startMs).toBe(4000)
    project = trimClip(project, project.clips[1].id, 4000, 7000)
    expect(project.clips[1].endMs).toBe(7000)
    project = moveClip(project, project.clips[1].id, 5000)
    expect(project.clips[1].startMs).toBe(5000)
    project = duplicateClip(project, project.clips[1].id)
    expect(project.clips).toHaveLength(3)
    const extra = project.clips[2].id
    project = deleteClip(project, extra)
    expect(project.clips.some((clip) => clip.id === extra)).toBe(false)
  })

  it('detaches audio into a synchronized audio clip', () => {
    let project = createDefaultProject(recording())
    project = detachAudio(project, 'clip-video-primary')
    const audio = project.clips.find((clip) => clip.kind === 'audio')
    const video = project.clips.find((clip) => clip.kind === 'video')
    expect(audio?.startMs).toBe(0)
    expect(audio?.endMs).toBe(10_000)
    expect(video?.audioLinked).toBe(false)
    expect(audioGainForClip(video!, 1000)).toBe(0)
    expect(audioGainForClip(audio!, 1000)).toBe(1)
  })

  it('adds imported media to the matching track without replacing the source recording', () => {
    let project = createDefaultProject(recording())
    const image = asset({ id: 'img-1', kind: 'image', name: 'still.png', mimeType: 'image/png' })
    const sound = asset({ id: 'aud-1', kind: 'audio', name: 'bed.mp3', mimeType: 'audio/mpeg', durationMs: 4000 })
    project = addAssetToTimeline(addAsset(project, image), image.id, 1000)
    project = addAssetToTimeline(addAsset(project, sound), sound.id, 0)
    expect(project.clips.some((clip) => clip.kind === 'image' && clip.assetId === 'img-1')).toBe(true)
    expect(project.clips.some((clip) => clip.kind === 'audio' && clip.assetId === 'aud-1')).toBe(true)
    project = removeAsset(project, 'img-1')
    expect(project.assets.some((item) => item.id === 'img-1')).toBe(false)
    expect(project.assets.some((item) => item.id === 'primary')).toBe(true)
  })

  it('creates timeline text with style and animation', () => {
    let project = createDefaultProject(recording())
    project = addTextClip(project, 'title', 500)
    const clip = project.clips.find((item) => item.kind === 'text')
    expect(clip?.track).toBe('text')
    expect(clip?.text?.content).toBe('Title')
    const anim = textAnim(clip!.text!, clip!, clip!.startMs)
    expect(anim.opacity).toBeLessThan(clip!.text!.opacity)
  })

  it('interpolates zoom, blur keyframes and crop aspect', () => {
    let project = createDefaultProject(recording())
    project = addZoomSegment(project, {
      startMs: 0,
      endMs: 2000,
      fromScale: 1,
      toScale: 2,
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.2,
      toY: 0.8,
      transitionMs: 2000,
    })
    expect(zoomAt(project.zoomSegments, 1000).scale).toBeCloseTo(1.5)
    project = addBlurRegion(project, {
      startMs: 0,
      endMs: 4000,
      rect: { x: 0, y: 0, width: 0.2, height: 0.2 },
    })
    const blurId = project.blurRegions[0].id
    project = addBlurKeyframe(project, blurId, 0, { x: 0, y: 0, width: 0.2, height: 0.2 })
    project = addBlurKeyframe(project, blurId, 2000, { x: 0.4, y: 0.4, width: 0.2, height: 0.2 })
    expect(blurRectAt(project.blurRegions[0], 1000).x).toBeCloseTo(0.2)
    project = setCropAspect(project, '9:16')
    expect(project.crop.aspect).toBe('9:16')
    expect(cropForAspect(1920, 1080, '16:9').width).toBe(1)
    project = rotateProject(project, 90)
    const size = outputSize(project)
    expect(project.crop.rotation).toBe(90)
    expect(size.width % 2).toBe(0)
    expect(size.height % 2).toBe(0)
    project = centerCrop(project)
    expect(project.crop.rect.x + project.crop.rect.width / 2).toBeCloseTo(0.5)
    project = resetCrop(project)
    expect(project.crop.rotation).toBe(0)
  })

  it('shares one undo history across tools', () => {
    let history = createHistory(createDefaultProject(recording()))
    history = pushHistory(history, addTextClip(history.present, 'title', 0))
    history = pushHistory(history, addZoomSegment(history.present, { startMs: 0, endMs: 1000 }))
    expect(history.present.clips.some((clip) => clip.kind === 'text')).toBe(true)
    history = undoHistory(history)
    expect(history.present.zoomSegments).toHaveLength(0)
    history = undoHistory(history)
    expect(history.present.clips.every((clip) => clip.kind !== 'text')).toBe(true)
    history = redoHistory(history)
    expect(history.present.clips.some((clip) => clip.kind === 'text')).toBe(true)
  })

  it('computes fade gain and real waveform peaks from samples', () => {
    expect(fadeGain(100, 0, 1000, 200, 0, 1, false)).toBeCloseTo(0.5)
    expect(fadeGain(500, 0, 1000, 0, 0, 1, true)).toBe(0)
    const peaks = downsamplePeaks([0, 0.2, -1, 0.1, 0.4, 0], 3)
    expect(peaks).toHaveLength(3)
    expect(Math.max(...peaks)).toBe(1)
  })

  it('does not invent missing codecs or bitrates', () => {
    const media = detailsFromAsset(asset({ id: 'a', kind: 'video', mimeType: 'video/webm' }))
    expect(media.videoCodec).toBe(UNKNOWN_META)
    expect(media.audioCodec).toBe(UNKNOWN_META)
    expect(media.bitrate).toBeUndefined()
    const clip = createDefaultProject(recording()).clips[0]
    expect(clipDetails(clip).speed).toBe(1)
    const details = projectDetails(createDefaultProject(recording()))
    expect(details.videoClips).toBe(1)
    expect(details.textElements).toBe(0)
  })

  it('classifies imported files by MIME type', () => {
    expect(kindFromFile(new File([], 'a.mp3', { type: 'audio/mpeg' }))).toBe('audio')
    expect(kindFromFile(new File([], 'a.gif', { type: 'image/gif' }))).toBe('gif')
    expect(kindFromFile(new File([], 'a.png', { type: 'image/png' }))).toBe('image')
    expect(kindFromFile(new File([], 'a.webm', { type: 'video/webm' }))).toBe('video')
  })

  it('round-trips a project through JSON without source blobs', () => {
    let project: EditorProject = createDefaultProject(recording())
    project = addTextClip(project, 'lower-third', 0)
    const copy = JSON.parse(JSON.stringify(project)) as EditorProject
    expect(copy.clips).toHaveLength(2)
    expect(copy.assets[0].recordingId).toBe('rec-1')
    expect('blob' in copy.assets[0]).toBe(false)
  })
})
