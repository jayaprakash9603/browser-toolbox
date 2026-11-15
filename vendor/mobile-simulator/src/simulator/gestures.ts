// Imported by the identity script too, so it must not import anything itself.

/** How far a phone lets a page be zoomed in, at most. */
export const MAX_ZOOM = 5;
/** Double tap zooms to this, around the tap. */
export const DOUBLE_TAP_ZOOM = 2.5;
/** A pull this far past the top, in the page's pixels, refreshes when let go. */
export const PULL_TO_REFRESH = 120;

/** The visual viewport: how far in, and where its top left is in the layout viewport. */
export type Zoom = { scale: number; x: number; y: number };

export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };

export type ZoomLimits = { min: number; max: number; allowed: boolean };

/**
 * What a page's `<meta name="viewport">` lets the user do. As in Chrome on Android,
 * `user-scalable=no`, or a `maximum-scale` of 1 or less, stops pinch and double tap zoom.
 */
export function zoomLimits(content: string | null): ZoomLimits {
  const values = new Map<string, string>();
  for (const part of (content ?? "").split(/[,;]/)) {
    const [key, value = ""] = part.split("=").map((s) => s.trim().toLowerCase());
    if (key) values.set(key, value);
  }
  const number = (key: string) => {
    const value = parseFloat(values.get(key) ?? "");
    return Number.isFinite(value) ? value : null;
  };
  const scalable = values.get("user-scalable");
  const min = Math.max(1, Math.min(number("minimum-scale") ?? 1, MAX_ZOOM));
  const max = Math.max(min, Math.min(number("maximum-scale") ?? MAX_ZOOM, MAX_ZOOM));
  const allowed = scalable !== "no" && scalable !== "0" && max > 1;
  return { min, max: allowed ? max : 1, allowed };
}

/** Keeps the scale within the limits and the visual viewport inside the layout viewport. */
export function clampZoom(
  { scale, x, y }: Zoom,
  width: number,
  height: number,
  { min, max }: Pick<ZoomLimits, "min" | "max">,
): Zoom {
  const s = Math.min(max, Math.max(min, scale));
  const clamp = (v: number, size: number) => Math.min(size - size / s, Math.max(0, v));
  return { scale: s, x: clamp(x, width), y: clamp(y, height) };
}

/**
 * Zooms to `scale` keeping the page point (`px`, `py`), in layout viewport pixels, where it is on
 * the screen, as fingers or a trackpad pinching there do.
 */
export function zoomAround(zoom: Zoom, scale: number, px: number, py: number): Zoom {
  const keep = zoom.scale / scale;
  return { scale, x: px - (px - zoom.x) * keep, y: py - (py - zoom.y) * keep };
}

/**
 * The iOS rubber band: the page follows the finger less the further it is pulled, and never
 * more than `dimension`. Signed like `distance`.
 */
export function rubberBand(distance: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  const pulled = Math.abs(distance);
  const band = (1 - 1 / ((pulled * constant) / dimension + 1)) * dimension;
  return Math.sign(distance) * band;
}

/** Android's stretch: how much taller the page is drawn, as a factor, for a pull. */
export function stretchScale(distance: number, dimension: number): number {
  return 1 + (Math.abs(rubberBand(distance, dimension, 0.4)) / Math.max(1, dimension)) * 0.5;
}

/** How far past the edge a flick that hits it at `velocity` (pixels a ms) carries the page. */
export function flingOvershoot(velocity: number): number {
  return Math.sign(velocity) * Math.min(120, Math.abs(velocity) * 40);
}

/** The scale for two fingers that started `startDistance` apart and are now `distance` apart. */
export function pinchScale(startScale: number, startDistance: number, distance: number): number {
  return startDistance > 0 ? (startScale * distance) / startDistance : startScale;
}

export type OverscrollEffect = "bounce" | "stretch" | "none";

/** The effect a device shows past the edge: iOS bounces, Android stretches. */
export function overscrollEffect(
  setting: "auto" | OverscrollEffect,
  platform: "ios" | "ipad" | "android" | "android-tablet" | null,
): OverscrollEffect {
  if (setting !== "auto") return setting;
  if (platform === "ios" || platform === "ipad") return "bounce";
  return platform ? "stretch" : "none";
}
