/**
 * Messages between the worker and the offscreen recorder page (src/offscreen), which records the
 * tab's video when the simulator's own page can't take it. The recording comes back in base64
 * chunks, because a Blob cannot be sent in a message.
 */

export type OffscreenRect = { x: number; y: number; width: number; height: number };

/** Worker → offscreen: take the tab's video through this stream id, cropped to `rect`. */
export type OffscreenStart = {
  __offscreen: "start";
  id: string;
  streamId: string;
  rect: OffscreenRect;
  viewport: { width: number; height: number };
  dpr: number;
  fps: number;
};
/** Worker → offscreen: begin recording (after the countdown). */
export type OffscreenGo = { __offscreen: "go"; id: string };
/** Worker → offscreen: finish, and send the recording back. */
export type OffscreenStop = { __offscreen: "stop"; id: string };

/** Offscreen → worker, relayed on to the tab that asked. */
export type OffscreenOut =
  | { __offscreenOut: "ready"; id: string }
  | { __offscreenOut: "chunk"; id: string; index: number; data: string }
  | { __offscreenOut: "done"; id: string; mimeType: string; durationMs: number; chunks: number }
  | { __offscreenOut: "error"; id: string; error: string };

/** Base64 characters per chunk: a multiple of 4, so each chunk decodes on its own. */
export const CHUNK_CHARS = 512 * 1024;

export function isOffscreenOut(value: unknown): value is OffscreenOut {
  return typeof value === "object" && value !== null && "__offscreenOut" in value;
}

/** Joins base64 chunks (in order) into a Blob of `mimeType`. */
export function blobFromChunks(chunks: readonly string[], mimeType: string): Blob {
  const parts: ArrayBuffer[] = chunks.map((chunk) => {
    const binary = atob(chunk);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  });
  return new Blob(parts, { type: mimeType });
}

/** Splits a data URL's base64 payload into chunks that decode on their own. */
export function chunkBase64(payload: string): string[] {
  const chunks: string[] = [];
  for (let at = 0; at < payload.length; at += CHUNK_CHARS) {
    chunks.push(payload.slice(at, at + CHUNK_CHARS));
  }
  return chunks;
}
