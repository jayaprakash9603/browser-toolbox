import type { Root } from "react-dom/client";

import { installTooltips } from "@/lib/tooltips";
import { documentStyles, shadowStyles } from "./styles";

/**
 * The full simulator drawn in a website's own tab, over the page. The site's frames are then
 * same-origin, so the login is sent: the reason this host exists (plan section 1).
 *
 * Opened from the Settings panel's "Full screen in the page", through the worker, after the
 * user's click. Closed from the simulator's own close button or Esc.
 */

type Mounted = { host: HTMLElement; root: Root; observer: MutationObserver };

let mounted: Mounted | null = null;

export async function openFullHost(): Promise<void> {
  if (mounted) return;

  // A custom element of our own, covering the window, with nothing from the page styling it.
  const host = document.createElement("mobile-sim-full");
  host.setAttribute(
    "style",
    "position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;" +
      "margin:0!important;padding:0!important;border:0!important;z-index:2147483647!important;" +
      "display:block!important;",
  );
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = shadowStyles();
  const container = document.createElement("div");
  container.setAttribute("style", "height:100%;width:100%;");
  shadow.append(style, container);
  installTooltips(container, container);

  if (!document.getElementById("__msim-inline-properties")) {
    const properties = document.createElement("style");
    properties.id = "__msim-inline-properties";
    properties.textContent = documentStyles();
    document.head?.append(properties);
  }

  document.documentElement.append(host);
  // Frameworks that render the whole document can drop elements they didn't make.
  const observer = new MutationObserver(() => {
    if (!host.isConnected) document.documentElement.append(host);
  });
  observer.observe(document.documentElement, { childList: true });

  // Set before the simulator's modules load, so they read the in-page mode and this container.
  window.__msimHost = { mode: "inpage", close: closeFullHost, container };
  const { renderSimulatorIn } = await import("@/simulator/in-page-entry");
  mounted = { host, root: renderSimulatorIn(container), observer };
}

export function closeFullHost(): void {
  if (!mounted) return;
  mounted.observer.disconnect();
  mounted.root.unmount();
  mounted.host.remove();
  mounted = null;
}
