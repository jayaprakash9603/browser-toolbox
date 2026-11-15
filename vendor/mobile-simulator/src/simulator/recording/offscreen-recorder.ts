import { callBridge } from "@/shared/bridge-client";
import type { OffscreenEventMessage } from "@/shared/bridge";
import { blobFromChunks, isOffscreenOut, type OffscreenOut } from "@/shared/offscreen";
import type { Recording, VideoFormat } from "./recorder";

/** A recording prepared through the offscreen page: `go` starts it, `stop` returns the video. */
export type PreparedOffscreen = {
  go: () => Promise<void>;
  stop: () => Promise<Recording>;
  release: () => void;
};

const STOP_TIMEOUT_MS = 60_000;

/**
 * Prepares a recording of this tab, cropped to `element`'s box, through the extension's offscreen
 * page. Resolves once the page is ready; nothing is recorded until `go`. Rejects with the reason
 * when the page can't take the tab, so the caller can fall back.
 */
export async function prepareOffscreen(
  element: Element,
  { fps, format }: { fps: number; format: VideoFormat },
): Promise<PreparedOffscreen> {
  const box = element.getBoundingClientRect();
  const response = await callBridge({
    type: "offscreen-start",
    rect: { x: box.left, y: box.top, width: box.width, height: box.height },
    viewport: { width: window.innerWidth, height: window.innerHeight },
    dpr: window.devicePixelRatio || 1,
    fps,
  });
  if (!response.ok) throw new Error(response.error);
  const id = response.id;

  // The recording arrives as chunks, possibly out of order, then a `done` that says how many.
  const chunks = new Map<number, string>();
  let mimeType = format.mimeType;
  let durationMs = 0;
  let expected = -1;
  let settled: ((recording: Recording) => void) | null = null;
  let failed: ((error: Error) => void) | null = null;
  const done = new Promise<Recording>((resolve, reject) => {
    settled = resolve;
    failed = reject;
  });
  const finishIfComplete = () => {
    if (expected < 0 || chunks.size < expected) return;
    const parts = Array.from({ length: expected }, (_, i) => chunks.get(i) ?? "");
    settled?.({ blob: blobFromChunks(parts, mimeType), format, durationMs });
  };

  const onEvent = (event: OffscreenOut) => {
    if (event.__offscreenOut === "chunk") chunks.set(event.index, event.data);
    if (event.__offscreenOut === "done") {
      mimeType = event.mimeType;
      durationMs = event.durationMs;
      expected = event.chunks;
    }
    if (event.__offscreenOut === "error") failed?.(new Error(event.error));
    finishIfComplete();
  };
  const listen = (raw: unknown) => {
    const event = (raw as Partial<OffscreenEventMessage> | null)?.__offscreenEvent;
    if (event && isOffscreenOut(event) && event.id === id) onEvent(event);
  };
  chrome.runtime.onMessage.addListener(listen);
  const off = () => chrome.runtime.onMessage.removeListener(listen);

  return {
    go: async () => {
      const reply = await callBridge({ type: "offscreen-go", id });
      if (!reply.ok) throw new Error(reply.error);
    },
    stop: async () => {
      await callBridge({ type: "offscreen-stop", id });
      const timer = setTimeout(
        () => failed?.(new Error("The recording didn't finish in time.")),
        STOP_TIMEOUT_MS,
      );
      try {
        return await done;
      } finally {
        clearTimeout(timer);
        off();
      }
    },
    release: () => {
      off();
      void callBridge({ type: "offscreen-stop", id });
    },
  };
}
