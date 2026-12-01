/**
 * Single console dump for Job Assistant page detection.
 *
 * Turn off: set JA_DETECT_CONSOLE to false.
 * Remove: delete this file and the `logJobDetection(...)` call in
 * `src/chrome/content/jobDetector/index.ts`.
 */
export const JA_DETECT_CONSOLE = true

export function logJobDetection(entry: Record<string, unknown>): void {
  if (!JA_DETECT_CONSOLE) return
  console.info('[JA detect]', entry)
}
