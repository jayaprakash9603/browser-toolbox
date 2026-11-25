export interface SseEvent {
  event?: string
  data: string
  id?: string
}

/**
 * Incremental SSE parser for a fetch `ReadableStream`. Yields one logical event per `data:` block.
 * Accepts both LF (`\n\n`) and CRLF (`\r\n\r\n`) event separators.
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
      let frame = takeSseFrame(buffer)
      while (frame) {
        const event = parseSseBlock(frame.raw)
        if (event) yield event
        buffer = frame.rest
        frame = takeSseFrame(buffer)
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

/** Parse a complete SSE body (buffered `BACKEND_REQUEST` responses). */
export function parseSseBody(body: string): SseEvent[] {
  const events: SseEvent[] = []
  let buffer = body.replace(/\r\n/g, '\n')
  if (!buffer.endsWith('\n\n')) buffer += '\n\n'
  let frame = takeSseFrame(buffer)
  while (frame) {
    const event = parseSseBlock(frame.raw)
    if (event) events.push(event)
    buffer = frame.rest
    frame = takeSseFrame(buffer)
  }
  return events
}

export function chatTextFromSse(body: string): { text: string; error?: string } {
  let text = ''
  let error: string | undefined
  for (const event of parseSseBody(body)) {
    let payload: { text?: string; token?: string; message?: string } | null
    try {
      payload = JSON.parse(event.data) as { text?: string; token?: string; message?: string }
    } catch {
      payload = null
    }
    if (event.event === 'error') {
      const message = payload?.message
      error = typeof message === 'string' && message.trim() ? message : event.data
      continue
    }
    if (event.event === 'token' && payload) {
      const piece = payload.text ?? payload.token
      if (piece) text += piece
    }
  }
  return { text, error }
}

function takeSseFrame(buffer: string): { raw: string; rest: string } | null {
  const crlf = buffer.indexOf('\r\n\r\n')
  const lf = buffer.indexOf('\n\n')
  let index = -1
  let size = 2
  if (crlf !== -1 && (lf === -1 || crlf <= lf)) {
    index = crlf
    size = 4
  } else if (lf !== -1) {
    index = lf
    size = 2
  }
  if (index === -1) return null
  return { raw: buffer.slice(0, index), rest: buffer.slice(index + size) }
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
