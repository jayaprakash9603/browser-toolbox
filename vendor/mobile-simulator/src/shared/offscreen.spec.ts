import { expect, test } from "vitest";

import { CHUNK_CHARS, blobFromChunks, chunkBase64 } from "./offscreen";

/** Reads a blob's bytes with FileReader, which the test environment's Blob supports. */
function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

test("a payload split into chunks joins back to the same bytes", async () => {
  const bytes = new Uint8Array(CHUNK_CHARS * 2 + 1234).map((_, i) => i % 251);
  const payload = Buffer.from(bytes).toString("base64");
  const chunks = chunkBase64(payload);
  expect(chunks.length).toBe(3);
  for (const chunk of chunks.slice(0, -1)) expect(chunk.length % 4).toBe(0);
  const blob = blobFromChunks(chunks, "video/webm");
  expect(blob.type).toBe("video/webm");
  expect(new Uint8Array(await readBlob(blob))).toEqual(bytes);
});
