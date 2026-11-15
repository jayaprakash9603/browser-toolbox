import { useEffect, useRef, type RefObject } from "react";

import { fromSimulator, MODE } from "./mode";
import { isTyping, shortcutFor, type ShortcutAction } from "./shortcuts";

/**
 * The simulator's keyboard: its shortcuts from the page and from the device frames, plus the
 * Ctrl/Cmd keys for the address bar and reload. Listeners are added once, so they read the
 * current handlers through refs.
 */
export function useSimulatorKeys({
  runShortcut,
  setOpenPanel,
  reloadAll,
  frames,
}: {
  runShortcut: (action: ShortcutAction) => void;
  setOpenPanel: (panel: "page") => void;
  reloadAll: () => void;
  frames: RefObject<Map<string, HTMLIFrameElement>>;
}): void {
  const shortcutRef = useRef(runShortcut);
  useEffect(() => {
    shortcutRef.current = runShortcut;
  });

  // A dialog or an open list owns the keyboard until it closes.
  const keyboardBusy = () =>
    !!document.querySelector('[role="dialog"], [role="alertdialog"], [role="listbox"]');

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const key = (event.data as { __msimKey?: unknown } | null)?.__msimKey;
      if (typeof key !== "string") return;
      if (![...frames.current.values()].some((f) => f.contentWindow === event.source)) return;
      const action = shortcutFor({ key });
      if (action && !keyboardBusy()) shortcutRef.current(action);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frames]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!fromSimulator(event)) return;
      const action = shortcutFor(event);
      const typing = action !== "close" && isTyping(event.target);
      if (action && !event.defaultPrevented && !typing && !keyboardBusy()) {
        event.preventDefault();
        shortcutRef.current(action);
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key === "l" && MODE !== "panel") {
        event.preventDefault();
        setOpenPanel("page");
      } else if (event.key === "r") {
        event.preventDefault();
        reloadAll();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [reloadAll, setOpenPanel]);
}
