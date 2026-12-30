/** Saves a blob through a temporary object URL. Browser-only; the caller guards for tests. */
export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Revoke after the click has been handled; the browser keeps the blob for the download itself.
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** Saves text as a file. */
export function downloadText(filename: string, text: string, mime: string): void {
  downloadBlobFile(filename, new Blob([text], { type: `${mime};charset=utf-8` }))
}

/** Filesystem-safe base name from a map title. */
export function fileBaseName(title: string): string {
  const withoutControls = Array.from(title, (char) => (char.charCodeAt(0) < 32 ? ' ' : char)).join(
    '',
  )
  const cleaned = withoutControls
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return (cleaned || 'mind-map').slice(0, 80)
}
