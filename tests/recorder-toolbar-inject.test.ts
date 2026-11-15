import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const PILL = resolve(process.cwd(), 'public/inject/recorder-pill.js')
const UNMOUNT = resolve(process.cwd(), 'public/inject/recorder-unmount.js')
const REGION = resolve(process.cwd(), 'public/inject/recorder-region.js')

describe('recorder floating toolbar inject', () => {
  const pill = readFileSync(PILL, 'utf8')
  const unmount = readFileSync(UNMOUNT, 'utf8')
  const region = readFileSync(REGION, 'utf8')

  it('ships a Stitch-style toolbar with recording and annotation controls', () => {
    expect(pill).toContain('toolbox-recorder-toolbar')
    expect(pill).toContain('RECORDER_PAUSE')
    expect(pill).toContain('RECORDER_STOP')
    expect(pill).toContain('RECORDER_DISCARD')
    expect(pill).toContain('Annotation pen')
    expect(pill).toContain('Drag to reposition')
    expect(pill).toContain('00:00:00')
    expect(pill).toContain('toolbox-recorder-overlay')
  })

  it('cleans the toolbar and overlay on unmount', () => {
    expect(unmount).toContain('toolbox-recorder-toolbar')
    expect(unmount).toContain('toolbox-recorder-overlay')
    expect(unmount).toContain('toolbox-recorder-pill')
  })

  it('lets the user confirm a cropped tab region', () => {
    expect(region).toContain('RECORDER_REGION_RESULT')
    expect(region).toContain('Record region')
  })
})
