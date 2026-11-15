import { DebuggerThrottle } from "@/simulator/debugger-throttle";
import { syncUserAgentRules } from "@/simulator/dynamic-rules";
import { hostAllowed } from "@/shared/inline";
import {
  isBridgeMessage,
  type BridgeRequest,
  type BridgeResponse,
  type OffscreenEventMessage,
} from "@/shared/bridge";
import {
  isOffscreenOut,
  type OffscreenGo,
  type OffscreenOut,
  type OffscreenStart,
  type OffscreenStop,
} from "@/shared/offscreen";
import { readSettings } from "@/storage/simulator-store";

/**
 * The worker's side of the simulator bridge. Every request is checked before it runs:
 *  - from the extension's own pages, or
 *  - from a website's tab the user has allowed the in-page phone on (same list as before).
 * Nothing else may slow, capture or save on the user's behalf.
 */

/** One throttle per tab, while the simulator on that tab has "Throttle everything" on. */
const throttles = new Map<number, DebuggerThrottle>();

export async function allowedCaller(sender: chrome.runtime.MessageSender): Promise<boolean> {
  if (sender.id !== chrome.runtime.id) return false;
  // Our own pages, including the full-screen overlay, which sits inside a website's tab.
  if ((sender.url ?? "").startsWith(chrome.runtime.getURL(""))) return true;
  // Otherwise a content script in a website's tab, which must be on the allow list.
  try {
    const host = new URL(sender.url ?? sender.tab?.url ?? "").hostname;
    const settings = await readSettings();
    return settings.inline.enabled && hostAllowed(host, settings.inline.hosts);
  } catch {
    return false;
  }
}

function tabOf(sender: chrome.runtime.MessageSender): number | null {
  return sender.tab?.id ?? null;
}

async function pushThrottleLost(tabId: number, reason: string): Promise<void> {
  const event = { __bridgeEvent: { type: "throttle-lost", reason } };
  // The page that started it: the tab's own content script, or an extension page.
  await chrome.tabs.sendMessage(tabId, event).catch(() => undefined);
  await chrome.runtime.sendMessage(event).catch(() => undefined);
}

async function run(
  request: BridgeRequest,
  sender: chrome.runtime.MessageSender,
): Promise<BridgeResponse> {
  switch (request.type) {
    case "rules-sync": {
      await syncUserAgentRules(request.devices, request.language);
      return { ok: true };
    }
    case "throttle-start": {
      const tabId = tabOf(sender);
      if (tabId === null) return { ok: false, error: "Only a tab can be slowed." };
      throttles.get(tabId)?.stop();
      const throttle = new DebuggerThrottle((reason) => {
        throttles.delete(tabId);
        void pushThrottleLost(
          tabId,
          reason === "canceled_by_user"
            ? "Images, styles and scripts are no longer slowed, because Chrome's debugging bar was closed."
            : "Images, styles and scripts are no longer slowed, because Chrome stopped the debugger.",
        );
      });
      try {
        await throttle.start(tabId);
      } catch {
        return {
          ok: false,
          error:
            "Images, styles and scripts can't be slowed, because Chrome's debugger couldn't attach. DevTools may already be open on this tab.",
        };
      }
      throttles.set(tabId, throttle);
      return { ok: true };
    }
    case "throttle-update": {
      const tabId = tabOf(sender);
      const throttle = tabId === null ? undefined : throttles.get(tabId);
      if (!throttle) return { ok: false, error: "Not slowing this tab." };
      throttle.update(request.networks);
      return { ok: true };
    }
    case "throttle-stop": {
      const tabId = tabOf(sender);
      if (tabId === null) return { ok: true };
      const throttle = throttles.get(tabId);
      throttles.delete(tabId);
      await throttle?.stop();
      return { ok: true };
    }
    case "capture-visible": {
      const windowId = sender.tab?.windowId;
      if (windowId === undefined) return { ok: false, error: "No tab to capture." };
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
        return { ok: true, dataUrl };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }
    case "tab-info": {
      return {
        ok: true,
        tabId: sender.tab?.id ?? null,
        windowId: sender.tab?.windowId ?? null,
        url: sender.tab?.url ?? null,
      };
    }
    case "download-save": {
      try {
        const downloadId = await chrome.downloads.download({
          url: request.dataUrl,
          filename: request.name,
          saveAs: false,
        });
        return { ok: true, downloadId: downloadId ?? null };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }
    case "permission-check": {
      const granted = await chrome.permissions.contains({ permissions: [request.permission] });
      return { ok: true, granted };
    }
    case "offscreen-start": {
      const tabId = tabOf(sender);
      if (tabId === null) return { ok: false, error: "Only a tab can be recorded." };
      const id = crypto.randomUUID();
      try {
        await ensureOffscreen();
        const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
        offscreenSessions.set(id, { tabId });
        const ready = waitForOffscreen(id);
        const start: OffscreenStart = {
          __offscreen: "start",
          id,
          streamId,
          rect: request.rect,
          viewport: request.viewport,
          dpr: request.dpr,
          fps: request.fps,
        };
        await chrome.runtime.sendMessage(start);
        const error = await ready;
        if (error) {
          offscreenSessions.delete(id);
          return { ok: false, error };
        }
        return { ok: true, id };
      } catch (error) {
        offscreenSessions.delete(id);
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }
    case "offscreen-go": {
      const message: OffscreenGo = { __offscreen: "go", id: request.id };
      await chrome.runtime.sendMessage(message).catch(() => undefined);
      return { ok: true };
    }
    case "offscreen-stop": {
      const message: OffscreenStop = { __offscreen: "stop", id: request.id };
      await chrome.runtime.sendMessage(message).catch(() => undefined);
      return { ok: true };
    }
  }
}

/** Offscreen recordings in progress: which tab asked for each, and who is waiting for it to start. */
const offscreenSessions = new Map<string, { tabId: number }>();
const offscreenReady = new Map<string, (error: string | null) => void>();

async function ensureOffscreen(): Promise<void> {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: "src/offscreen/index.html",
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification: "Record the simulator's tab, cropped to the devices, while the studio is open.",
  });
}

/** Resolves with null once the recorder is ready, or with its error. Gives up after 10 seconds. */
function waitForOffscreen(id: string): Promise<string | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      offscreenReady.delete(id);
      resolve("The recorder didn't start in time.");
    }, 10_000);
    offscreenReady.set(id, (error) => {
      clearTimeout(timer);
      offscreenReady.delete(id);
      resolve(error);
    });
  });
}

/**
 * Forwards the offscreen recorder's messages to the tab that asked: the simulator's content script
 * gets them through `tabs.sendMessage`, and the simulator's own pages through the broadcast.
 */
function relayOffscreen(message: OffscreenOut): void {
  if (message.__offscreenOut === "ready" || message.__offscreenOut === "error") {
    const ready = offscreenReady.get(message.id);
    if (ready) ready(message.__offscreenOut === "error" ? message.error : null);
  }
  const session = offscreenSessions.get(message.id);
  const event: OffscreenEventMessage = { __offscreenEvent: message };
  if (session) void chrome.tabs.sendMessage(session.tabId, event).catch(() => undefined);
  void chrome.runtime.sendMessage(event).catch(() => undefined);
  if (message.__offscreenOut === "done" || message.__offscreenOut === "error") {
    offscreenSessions.delete(message.id);
  }
}

/** Starts answering the simulator's bridge requests. Other messages are left to other listeners. */
export function registerBridge(): void {
  chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    // The offscreen recorder is ours; its messages are relayed, never run as requests.
    if (isOffscreenOut(raw) && sender.url?.startsWith(chrome.runtime.getURL("src/offscreen/"))) {
      relayOffscreen(raw);
      return false;
    }
    if (!isBridgeMessage(raw)) return false;
    void (async () => {
      if (!(await allowedCaller(sender))) {
        sendResponse({ ok: false, error: "Not allowed from here." });
        return;
      }
      try {
        sendResponse(await run(raw.__bridge, sender));
      } catch (error) {
        sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    })();
    return true;
  });
}
