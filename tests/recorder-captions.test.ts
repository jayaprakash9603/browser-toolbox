import { describe, expect, it } from 'vitest'

import { activeCaption, cuesToSrt, cuesToVtt, parseCaptionFile } from '@/core/recorder/captions'

describe('recording captions', () => {
  it('round-trips webvtt and srt', () => {
    const cues = parseCaptionFile(`WEBVTT

00:00:01.000 --> 00:00:02.500
Hello

00:00:03.000 --> 00:00:04.000
World`)
    expect(cues).toHaveLength(2)
    expect(cues[0].text).toBe('Hello')
    expect(cuesToVtt(cues)).toContain('00:00:01.000 --> 00:00:02.500')
    expect(cuesToSrt(cues)).toContain('00:00:01,000 --> 00:00:02,500')
  })

  it('parses srt commas', () => {
    const cues = parseCaptionFile(`1
00:00:00,000 --> 00:00:01,000
Hi`)
    expect(cues[0]?.text).toBe('Hi')
    expect(activeCaption(cues, 500)?.text).toBe('Hi')
    expect(activeCaption(cues, 2000)).toBeUndefined()
  })
})
