import { describe, expect, it } from 'vitest'

import { chatTextFromSse, parseSseBody } from '@/core/backend/sse'

describe('SSE chat parsing', () => {
  it('reads token events from LF-delimited SSE', () => {
    const body = [
      'event: status',
      'data: {"phase":"thinking"}',
      '',
      'event: token',
      'data: {"index":0,"text":"Hello"}',
      '',
      'event: token',
      'data: {"index":1,"text":" there"}',
      '',
      'event: message_end',
      'data: {"message_id":"m1"}',
      '',
      '',
    ].join('\n')
    expect(chatTextFromSse(body)).toEqual({ text: 'Hello there', error: undefined })
    expect(parseSseBody(body).map((event) => event.event)).toEqual([
      'status',
      'token',
      'token',
      'message_end',
    ])
  })

  it('reads token events from CRLF-delimited SSE', () => {
    const body = [
      'event: token',
      'data: {"text":"Hi"}',
      '',
      'event: error',
      'data: {"message":"nope"}',
      '',
      '',
    ].join('\r\n')
    expect(chatTextFromSse(body)).toEqual({ text: 'Hi', error: 'nope' })
  })
})
