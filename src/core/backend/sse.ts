export interface SseEvent {
  event?: string
  data: string
  id?: string
}

/**
 * Incremental SSE parser for a fetch `ReadableStream`. Yields one logical event per `data:` block.
 */
export async function* parseSseStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<SseEvent> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let split = buffer.indexOf('\n\n')
      while (split !== -1) {
        const raw = buffer.slice(0, split)
        buffer = buffer.slice(split + 2)
        const event = parseSseBlock(raw)
        if (event) yield event
        split = buffer.indexOf('\n\n')
      }
    }
    buffer += decoder.decode()
    const tail = buffer.trim()
    if (tail) {
      const event = parseSseBlock(tail)
      if (event) yield event
    }
  } finally {
    reader.releaseLock()
  }
}

function parseSseBlock(block: string): SseEvent | null {
  const lines = block.split(/\r?\n/)
  let event: string | undefined
  let id: string | undefined
  const dataLines: string[] = []

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^\s/, '')
    switch (field) {
      case 'event':
        event = value
        break
      case 'id':
        id = value
        break
      case 'data':
        dataLines.push(value)
        break
      default:
        break
    }
  }

  if (!dataLines.length) return null
  return { event, id, data: dataLines.join('\n') }
}