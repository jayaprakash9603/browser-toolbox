import type { CaptionCue } from './types'

function pad(value: number, size = 2): string {
  return String(value).padStart(size, '0')
}

export function formatCaptionTimestamp(ms: number, fractionalSep: '.' | ',' = '.'): string {
  const total = Math.max(0, Math.round(ms))
  const hours = Math.floor(total / 3_600_000)
  const minutes = Math.floor((total % 3_600_000) / 60_000)
  const seconds = Math.floor((total % 60_000) / 1000)
  const millis = total % 1000
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${fractionalSep}${pad(millis, 3)}`
}

function parseTimestamp(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  const millis = Number(match[4].padEnd(3, '0'))
  return hours * 3_600_000 + minutes * 60_000 + seconds * 1000 + millis
}

export function cuesToVtt(cues: readonly CaptionCue[]): string {
  const lines = ['WEBVTT', '']
  for (const cue of [...cues].sort((a, b) => a.startMs - b.startMs)) {
    lines.push(`${formatCaptionTimestamp(cue.startMs)} --> ${formatCaptionTimestamp(cue.endMs)}`)
    lines.push(cue.text.replace(/\r\n/g, '\n').trim() || ' ')
    lines.push('')
  }
  return lines.join('\n')
}

export function cuesToSrt(cues: readonly CaptionCue[]): string {
  return [...cues]
    .sort((a, b) => a.startMs - b.startMs)
    .map((cue, index) => {
      const start = formatCaptionTimestamp(cue.startMs, ',')
      const end = formatCaptionTimestamp(cue.endMs, ',')
      return `${index + 1}\n${start} --> ${end}\n${cue.text.replace(/\r\n/g, '\n').trim() || ' '}\n`
    })
    .join('\n')
}

function splitBlocks(text: string): string[] {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
}

function parseCueBlock(block: string, index: number): CaptionCue | null {
  const lines = block.split('\n').map((line) => line.trim()).filter((line) => line && line !== 'WEBVTT')
  if (!lines.length) return null
  let timingIndex = lines.findIndex((line) => line.includes('-->'))
  if (timingIndex < 0) return null
  const timing = lines[timingIndex].replace(/[^\d:.,\- >]/g, ' ')
  const parts = timing.split('-->').map((part) => part.trim())
  if (parts.length < 2) return null
  const startMs = parseTimestamp(parts[0].split(' ')[0] ?? '')
  const endMs = parseTimestamp(parts[1].split(' ')[0] ?? '')
  if (startMs == null || endMs == null) return null
  const text = lines.slice(timingIndex + 1).join('\n').trim()
  return { id: `cue-${index}-${startMs}`, startMs, endMs, text }
}

export function parseCaptionFile(text: string): CaptionCue[] {
  const cues: CaptionCue[] = []
  for (const block of splitBlocks(text)) {
    const cue = parseCueBlock(block, cues.length)
    if (cue) cues.push(cue)
  }
  return cues.sort((a, b) => a.startMs - b.startMs)
}

export function activeCaption(cues: readonly CaptionCue[], timeMs: number): CaptionCue | undefined {
  return cues.find((cue) => timeMs >= cue.startMs && timeMs <= cue.endMs)
}

export function newCaptionCue(startMs: number, endMs = startMs + 2000, text = ''): CaptionCue {
  return { id: crypto.randomUUID(), startMs: Math.max(0, startMs), endMs: Math.max(startMs + 200, endMs), text }
}
