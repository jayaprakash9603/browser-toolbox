import { downsamplePeaks } from './geometry'

export async function computeWaveform(blob: Blob, buckets = 160): Promise<number[]> {
  if (blob.size === 0) return Array.from({ length: buckets }, () => 0)
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtor) return Array.from({ length: buckets }, () => 0)
  const ctx = new AudioCtor()
  try {
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer())
    const channel = buffer.getChannelData(0)
    return downsamplePeaks(channel, buckets)
  } catch {
    return Array.from({ length: buckets }, () => 0)
  } finally {
    await ctx.close().catch(() => undefined)
  }
}
