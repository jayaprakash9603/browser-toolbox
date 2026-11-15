import { callBridge } from "@/shared/bridge-client";
import type { Device } from "@/shared/types";

/**
 * The simulator's calls to the background worker, in one place. Each works the same from an
 * extension page and from the in-page host (plan section 10.3).
 */

/**
 * Chrome allows two captures of the visible tab a second. Every capture goes through this queue,
 * so they never come closer together than the gap below, whichever part of the simulator asks.
 */
const CAPTURE_GAP_MS = 600;
let captureQueue: Promise<unknown> = Promise.resolve();
let lastCaptureAt = Number.NEGATIVE_INFINITY;

/** A screenshot of the visible tab, as a PNG data URL. Throws with Chrome's reason on failure. */
export function captureVisible(): Promise<string> {
  const next = captureQueue.then(async () => {
    const wait = lastCaptureAt + CAPTURE_GAP_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastCaptureAt = Date.now();
    const response = await callBridge({ type: "capture-visible" });
    if (!response.ok) throw new Error(response.error);
    return response.dataUrl;
  });
  captureQueue = next.catch(() => undefined);
  return next;
}

/** The tab the simulator runs in, or nulls where the worker can't tell. */
export async function tabInfo(): Promise<{ tabId: number | null; windowId: number | null }> {
  const response = await callBridge({ type: "tab-info" });
  return response.ok
    ? { tabId: response.tabId, windowId: response.windowId }
    : { tabId: null, windowId: null };
}

/** Sets the per-device User-Agent and language rules for these devices. */
export function syncRules(devices: readonly Device[], language: string): Promise<void> {
  return callBridge({ type: "rules-sync", devices: [...devices], language }).then(() => undefined);
}

/**
 * The tab the simulator is in: from the extension page's own API where it has one, or through
 * the worker from the in-page host, whose content script has no tabs API.
 */
export async function currentTabId(): Promise<number | null> {
  if (typeof chrome !== "undefined" && chrome.tabs?.getCurrent) {
    return (await chrome.tabs.getCurrent())?.id ?? null;
  }
  return (await tabInfo()).tabId;
}

/** Opens a page in a new tab: through the tabs API on an extension page, else a plain link. */
export function openInNewTab(url: string): void {
  if (typeof chrome !== "undefined" && chrome.tabs?.create) void chrome.tabs.create({ url });
  else window.open(url, "_blank", "noopener");
}
