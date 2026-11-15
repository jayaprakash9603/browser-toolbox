import { useEffect, useRef, type RefObject } from "react";

import { TAB_SCROLL_PORT, TAB_SCROLL_SCRIPT } from "@/shared/constants";

type Scroll = { ratio?: unknown; section?: unknown };

/**
 * Keeps the side panel's devices scrolled with the page in the tab it follows, both ways. A
 * small script goes into that tab while this is on, again each time it loads a page; the port
 * to it closes with the panel, and the script then does nothing.
 */
export function useTabScrollSync(
  enabled: boolean,
  url: string,
  frames: RefObject<Map<string, HTMLIFrameElement>>,
  bySection: boolean,
) {
  const bySectionRef = useRef(bySection);
  useEffect(() => {
    bySectionRef.current = bySection;
  });

  useEffect(() => {
    if (!enabled || !url) return;
    let port: chrome.runtime.Port | null = null;
    let tabId: number | undefined;
    let stopped = false;

    const connect = async () => {
      port?.disconnect();
      port = null;
      const win = await chrome.windows.getCurrent();
      const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
      if (stopped || tab?.id === undefined) return;
      tabId = tab.id;
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: [TAB_SCROLL_SCRIPT] });
      } catch {
        // A page Chrome keeps extensions out of, such as the Web Store.
        return;
      }
      if (stopped) return;
      const opened = chrome.tabs.connect(tabId, { name: TAB_SCROLL_PORT, frameId: 0 });
      port = opened;
      opened.onMessage.addListener((message: { scroll?: Scroll }) => {
        const scroll = message?.scroll;
        if (typeof scroll?.ratio !== "number") return;
        const section = bySectionRef.current ? (scroll.section ?? null) : null;
        for (const iframe of frames.current.values()) {
          iframe.contentWindow?.postMessage(
            { __simScrollApply: true, ratio: scroll.ratio, section },
            "*",
          );
        }
      });
      opened.onDisconnect.addListener(() => {
        if (port === opened) port = null;
      });
    };

    // A reload keeps the address, so the new page is found by its load finishing.
    const onUpdated = (id: number, change: chrome.tabs.OnUpdatedInfo) => {
      if (id === tabId && change.status === "complete") void connect();
    };
    const onMessage = (event: MessageEvent) => {
      const data = event.data as ({ __simScroll?: unknown } & Scroll) | null;
      if (!port || data?.__simScroll !== true || typeof data.ratio !== "number") return;
      if (![...frames.current.values()].some((f) => f.contentWindow === event.source)) return;
      const section = bySectionRef.current ? (data.section ?? null) : null;
      port.postMessage({ apply: { ratio: data.ratio, section } });
    };

    void connect();
    chrome.tabs.onUpdated.addListener(onUpdated);
    window.addEventListener("message", onMessage);
    return () => {
      stopped = true;
      port?.disconnect();
      chrome.tabs.onUpdated.removeListener(onUpdated);
      window.removeEventListener("message", onMessage);
    };
  }, [enabled, url, frames]);
}
