import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { stampRecorderPillArgs } from '@/chrome/background/recorder/injectPage'
import type { RecorderOverlayPrefs, RecorderSession } from '@/core/recorder/types'

const PILL = resolve(process.cwd(), 'public/inject/recorder-pill.js')
const INJECT_PAGE = resolve(process.cwd(), 'src/chrome/background/recorder/injectPage.ts')
const UNMOUNT = resolve(process.cwd(), 'public/inject/recorder-unmount.js')
const REGION = resolve(process.cwd(), 'public/inject/recorder-region.js')
const REGION_LIVE = resolve(process.cwd(), 'public/inject/recorder-region-live.js')

function serialized<T extends (...args: never[]) => unknown>(fn: T): T {
  return new Function(`return (${fn.toString()})`)() as T
}

describe('recorder floating toolbar inject', () => {
  const pill = readFileSync(PILL, 'utf8')
  const unmount = readFileSync(UNMOUNT, 'utf8')
  const region = readFileSync(REGION, 'utf8')
  const regionLive = readFileSync(REGION_LIVE, 'utf8')

  it('ships a Stitch-style toolbar with recording and annotation controls', () => {
    expect(pill).toContain('toolbox-recorder-toolbar')
    expect(pill).toContain('RECORDER_PAUSE')
    expect(pill).toContain('RECORDER_STOP')
    expect(pill).toContain('RECORDER_DISCARD')
    expect(pill).toContain('Annotation pen')
    expect(pill).toContain('Drag to reposition')
    expect(pill).toContain('00:00:00')
    expect(pill).toContain('toolbox-recorder-overlay')
    expect(pill).not.toContain('Annotations sit on this page')
    expect(pill).not.toContain('captureNote')
    expect(pill).toContain('Collapse floating toolbar')
    expect(pill).toContain('Expand toolbar')
    expect(pill).toContain('Resume recording')
    expect(pill).toContain("full.style.display = collapsed ? 'none' : 'flex'")
    expect(pill).toContain("mini.style.display = collapsed ? 'flex' : 'none'")
    expect(pill).toContain('miniPause')
    expect(pill).not.toContain('miniTime')
    expect(pill).toContain("dock.title = collapsed ? 'Drag to reposition' : ''")
    expect(pill).toContain('startDragFrom')
    expect(pill).toContain('click again to turn off')
    expect(pill).toContain('syncCursorHighlights')
    expect(pill).toContain('overlayTracksPointer')
    expect(pill).toContain("event.key === 'Escape' && (cursorMode !== 'pointer' || tool !== 'pointer')")
    expect(pill).toContain("let tool = 'pointer'")
    expect(pill).toContain('if (!force && tool === next)')
    expect(pill).toContain('eraseAt')
    expect(pill).toContain('hitsShape')
    expect(pill).toContain('distToSegment')
    expect(pill).toContain('eraser-brush')
    expect(pill).toContain("d += 'C'")
    expect(pill).toContain('erasing')
    expect(pill).toContain('.wrap{opacity:.42;transition:opacity .18s ease}')
    expect(pill).toContain('.wrap.idle{opacity:.28}')
    expect(pill).toContain('.wrap:hover,.wrap:focus-within,.wrap.dragging{opacity:1}')
    expect(pill).toContain('updateLiveStroke')
    expect(pill).toContain('beginLiveStroke')
    expect(pill).toContain('commitPendingText')
    expect(pill).toContain("event.target.tagName === 'TEXTAREA'")
    expect(pill).toContain('onClickHighlightPointer')
    expect(pill).toContain('showClickRipple')
    expect(pill).toContain("cursorMode === 'click'")
    expect(pill).toContain("|| cursorMode === 'click'")
    expect(pill).toContain('__tbxRecorderOverlayCmd')
    expect(pill).toContain("cmd.op === 'dock'")
    expect(pill).toContain("cmd.op === 'pointer'")
    expect(pill).toContain("host.style.display = cmd.on ? '' : 'none'")
    expect(pill).toContain('pointerFromCmd')
    expect(pill).toContain('beginToolAt')
    expect(pill).toContain("cmd.op === 'addText'")
    expect(pill).toContain("cmd.op === 'style'")
    expect(pill).toContain('setTool(String(cmd.tool), true)')
    expect(pill).toContain("setCursor(String(cmd.mode || 'pointer'), true)")
    expect(pill).toContain("if (tool === 'text') return")
  })

  it('opens on-page Draw as the recording UI instead of the Stitch dock', () => {
    const injectPage = readFileSync(INJECT_PAGE, 'utf8')
    expect(injectPage).toContain('injectRecordingPageDraw')
    expect(injectPage).toContain('endRecordingPageDraw')
  })

  it('paints the 3-2-1 countdown before the Draw overlay can cover the tab', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/chrome/background/recorder/index.ts'), 'utf8')
    const begin = source.slice(
      source.indexOf('async function beginCountdown'),
      source.indexOf('const CAPTURE_TARGET_WAIT_MS'),
    )
    const countdownAt = begin.indexOf('injectRecorderCountdown')
    const sessionAt = begin.indexOf('await setSession(next)')
    expect(countdownAt).toBeGreaterThan(-1)
    expect(sessionAt).toBeGreaterThan(countdownAt)
    const start = source.slice(source.indexOf('async function startTabCapture'), source.indexOf('async function startPageCapture'))
    expect(start).toContain('await beginCountdown(session, tabId)')
    expect(start).not.toContain('await setSession(createSession')
  })

  it('cleans the toolbar and overlay on unmount', () => {
    expect(unmount).toContain('toolbox-recorder-toolbar')
    expect(unmount).toContain('toolbox-recorder-overlay')
    expect(unmount).toContain('toolbox-recorder-pill')
  })

  it('lets the user confirm a cropped tab region', () => {
    expect(region).toContain('RECORDER_REGION_RESULT')
    expect(region).toContain('recorderRegionRecord')
    expect(region).toContain('recorderRegionPickerHint')
    expect(region).toContain('recorderRegionCancel')
  })

  it('shows a movable dashed frame while a region is recording', () => {
    expect(regionLive).toContain('toolbox-recorder-region-live')
    expect(regionLive).toContain('RECORDER_CROP_UPDATE')
    expect(regionLive).not.toContain('recorderRegionLiveLabel')
    expect(regionLive).not.toContain('Recording this region')
    expect(regionLive).toContain('outline:2px dashed')
    expect(unmount).toContain('toolbox-recorder-region-live')
  })

  it('excludes the dashed guide from the captured region', () => {
    expect(regionLive).toContain('toolbox-recorder-region-hole')
    expect(regionLive).toContain('CropTarget')
    expect(regionLive).toContain('RestrictionTarget')
    expect(regionLive).toContain('RECORDER_CROP_TARGET')
    expect(regionLive).toContain('RECORDER_RESTRICTION_TARGET')
    expect(regionLive).toContain('document.documentElement.appendChild(host)')
    expect(regionLive).toContain('viewportWidth')
    expect(regionLive).toContain('if (initial) w.__tbxRecorderRegionLive(initial)')
    expect(regionLive).not.toContain('initial || null')
    expect(unmount).toContain('toolbox-recorder-region-hole')
  })

  it('mounts from a stamped session without waiting on chrome.storage.session', () => {
    expect(pill).not.toMatch(/await chrome\.storage/)
    expect(pill).toContain('__tbxRecorderPillSession')
    expect(stampRecorderPillArgs.toString()).not.toMatch(/from '|require\(/)
    const session = {
      id: 'rec',
      source: 'tab',
      host: 'offscreen',
      phase: 'recording',
      createdAt: 1,
      startedAt: 1,
      pausedMs: 0,
      pausedAt: 0,
    } satisfies RecorderSession
    const prefs = { showAnnotations: true } as RecorderOverlayPrefs
    serialized(stampRecorderPillArgs)(session, prefs)
    expect((globalThis as { __tbxRecorderPillSession?: RecorderSession }).__tbxRecorderPillSession).toEqual(session)
  })
})
