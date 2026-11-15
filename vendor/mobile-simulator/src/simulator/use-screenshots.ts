import { useState } from "react";

import type { Pane } from "./environments";
import { captureScreens, settle, type Capture } from "./screenshot/capture";
import { captureFullPage, type FullPageShot } from "./screenshot/full-page";

// How long the open panel takes to fade before a screenshot.
const PANEL_FADE_MS = 250;

/**
 * The screenshot and the full-page screenshot of the devices on screen. Each takes an open panel
 * out of the way first, so it isn't in the picture.
 */
export function useScreenshots({
  shown,
  panes,
  rotations,
  openPanel,
  setOpenPanel,
  warning,
  showWarning,
  paneName,
}: {
  shown: readonly unknown[];
  panes: readonly Pane[];
  rotations: Record<string, boolean | undefined>;
  openPanel: unknown;
  setOpenPanel: (panel: null) => void;
  warning: unknown;
  showWarning: (text: string, key: string) => void;
  paneName: (pane: Pane) => string;
}) {
  const [capturing, setCapturing] = useState(false);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [fullPages, setFullPages] = useState<FullPageShot[] | null>(null);
  const [fullPageProgress, setFullPageProgress] = useState<number | null>(null);

  async function takeScreenshot() {
    if (shown.length === 0 || capturing) return;
    const panelWasOpen = openPanel !== null;
    setOpenPanel(null);
    setCapturing(true);
    try {
      await settle(panelWasOpen || warning ? PANEL_FADE_MS : 0);
      const taken = await captureScreens(
        panes.map(({ key, device }) => ({ device, key, rotated: !!rotations[device.id] })),
      );
      if (taken.screens.length === 0) {
        showWarning("Scroll a device into view to take a screenshot of it.", "shot-off-screen");
      } else {
        setCapture(taken);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      showWarning(`The screenshot failed: ${message}`, "shot-failed");
    } finally {
      setCapturing(false);
    }
  }

  async function takeFullPage() {
    if (panes.length === 0 || capturing) return;
    const panelWasOpen = openPanel !== null;
    setOpenPanel(null);
    setCapturing(true);
    setFullPageProgress(0);
    const shots: FullPageShot[] = [];
    try {
      await settle(panelWasOpen || warning ? PANEL_FADE_MS : 0);
      for (const [i, pane] of panes.entries()) {
        shots.push(
          await captureFullPage(pane.key, paneName(pane), (done) =>
            setFullPageProgress((i + done) / panes.length),
          ),
        );
      }
      setFullPages(shots);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      showWarning(`The full-page screenshot failed: ${message}`, "shot-failed");
      if (shots.length > 0) setFullPages(shots);
    } finally {
      setCapturing(false);
      setFullPageProgress(null);
    }
  }

  return {
    capturing,
    capture,
    setCapture,
    fullPages,
    setFullPages,
    fullPageProgress,
    takeScreenshot,
    takeFullPage,
  };
}
