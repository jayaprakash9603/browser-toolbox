// Injected into the tab the side panel follows, only while Tools → "Scrolling with the page in the tab"
// is on. It reports where the page is scrolled and scrolls where it's told, over a port the
// side panel opens; once the panel closes the port, it does nothing. Bundled on its own like
// the device-frame script, so imports stay relative.
import { TAB_SCROLL_PORT } from "../shared/constants";
import { scrollReport, scrollTopFor } from "../shared/section-anchor";

declare global {
  interface Window {
    __msimTabScroll?: true;
  }
}

if (!window.__msimTabScroll) {
  window.__msimTabScroll = true;
  let port: chrome.runtime.Port | null = null;
  let suppressOnce = false;
  let frame: number | null = null;

  window.addEventListener(
    "scroll",
    () => {
      if (!port) return;
      if (suppressOnce) {
        suppressOnce = false;
        return;
      }
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        port?.postMessage({ scroll: scrollReport() });
      });
    },
    { passive: true },
  );

  chrome.runtime.onConnect.addListener((connected) => {
    if (connected.name !== TAB_SCROLL_PORT) return;
    port?.disconnect();
    port = connected;
    connected.onMessage.addListener(
      (message: { apply?: { ratio?: unknown; section?: unknown } }) => {
        const apply = message?.apply;
        if (!apply || typeof apply.ratio !== "number") return;
        const top = scrollTopFor(apply.ratio, apply.section);
        suppressOnce = Math.abs(top - window.scrollY) > 0.5;
        window.scrollTo({ top, behavior: "instant" });
      },
    );
    connected.onDisconnect.addListener(() => {
      if (port === connected) port = null;
    });
  });
}
