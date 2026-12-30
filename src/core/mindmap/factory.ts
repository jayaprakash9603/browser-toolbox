import { FORMAT_ID, SCHEMA_VERSION, type MindMapDocument } from './types'

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** Random id matching `^[A-Za-z0-9_-]{1,64}$`. Prefix examples: `t` (topic), `rel` (relation). */
export function newId(prefix: 't' | 'rel'): string {
  const bytes = new Uint8Array(10)
  crypto.getRandomValues(bytes)
  let body = ''
  for (const byte of bytes) body += ALPHABET[byte % ALPHABET.length]
  return `${prefix}_${body}`
}

export function createEmptyDocument(title = 'New mind map'): MindMapDocument {
  return {
    format: FORMAT_ID,
    schemaVersion: SCHEMA_VERSION,
    title,
    layout: 'side',
    theme: 'light',
    root: { id: newId('t'), text: title, children: [] },
    relations: [],
    extensions: {},
  }
}
