/**
 * Typed messages between the simulator (on an extension page, or in a website's tab through the
 * in-page host) and the background worker, for the calls a page cannot make itself.
 *
 * Every request is sent as `{ __bridge: request }` through `chrome.runtime.sendMessage`, and the
 * worker answers with a `BridgeResponse`. The worker takes the tab from the sender, so a request
 * never names a tab the caller doesn't own.
 */
import type { NetworkConditions } from "@/shared/network";
import type { Device } from "@/shared/types";

export type BridgeRequest =
  /** Per-device User-Agent and language rules for the frames of the given devices. */
  | { type: "rules-sync"; devices: Device[]; language: string }
  /** Starts slowing the tab's images, styles and scripts through the debugger. */
  | { type: "throttle-start" }
  /** Sets the network conditions per device, keyed by device id. */
  | { type: "throttle-update"; networks: Record<string, NetworkConditions | null> }
  | { type: "throttle-stop" }
  /** A screenshot of the visible tab, as a PNG data URL. */
  | { type: "capture-visible" }
  /** The tab the caller is in, so it can be found by id. */
  | { type: "tab-info" }
  /** Saves a file (blob as data URL) through the downloads API. */
  | { type: "download-save"; name: string; dataUrl: string }
  /** Whether the downloads permission is already granted. */
  | { type: "permission-check"; permission: "downloads" | "downloads.open" | "debugger" }
  /**
   * Records the caller's tab through the offscreen page, cropped to `rect` (CSS pixels of the
   * viewport). Answers once it is ready; recording starts with `offscreen-go`.
   */
  | {
      type: "offscreen-start";
      rect: { x: number; y: number; width: number; height: number };
      viewport: { width: number; height: number };
      dpr: number;
      fps: number;
    }
  /** Starts the recording that `offscreen-start` prepared, after the countdown. */
  | { type: "offscreen-go"; id: string }
  /** Ends it; the recording comes back as `offscreen-event` messages for that id. */
  | { type: "offscreen-stop"; id: string };

export type BridgeResponse<R extends BridgeRequest = BridgeRequest> = R extends {
  type: "capture-visible";
}
  ? { ok: true; dataUrl: string } | { ok: false; error: string }
  : R extends { type: "tab-info" }
    ? { ok: true; tabId: number | null; windowId: number | null; url: string | null }
    : R extends { type: "download-save" }
      ? { ok: true; downloadId: number | null } | { ok: false; error: string }
      : R extends { type: "permission-check" }
        ? { ok: true; granted: boolean }
        : R extends { type: "offscreen-start" }
          ? { ok: true; id: string } | { ok: false; error: string }
          : { ok: true } | { ok: false; error: string };

/** Pushed from the worker to the page that started a throttle. */
export type BridgeEvent = { type: "throttle-lost"; reason: string };

/** The offscreen recorder's progress, pushed from the worker to the page that asked. */
export type OffscreenEventMessage = { __offscreenEvent: import("./offscreen").OffscreenOut };

export type BridgeMessage = { __bridge: BridgeRequest };
export type BridgeEventMessage = { __bridgeEvent: BridgeEvent };

export function isBridgeMessage(value: unknown): value is BridgeMessage {
  return typeof value === "object" && value !== null && "__bridge" in value;
}

/** The network conditions of each shown device, keyed by device id. */
export type NetworksByDevice = Record<string, NetworkConditions | null>;
