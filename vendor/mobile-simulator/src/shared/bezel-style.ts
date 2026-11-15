import { frameVariants } from "./frames";
import type { Device } from "./types";

/**
 * Our own frame shapes, for devices without real frame art (src/shared/frames.generated.ts).
 * A phone's top cut-out depends on its family: Android phones get a centred punch-hole, the
 * iPhone 14 a notch, the iPhone SE none (its home button is at the bottom).
 */
export type TopCut = "island" | "notch" | "punch" | "none";

/** True when a device has real frame art, not the basic frame drawn here. */
export function hasFrameArt(deviceId: string): boolean {
  return frameVariants(deviceId).length > 0;
}

const NOTCH_IDS = new Set(["iphone-14"]);
const NO_CUT_IDS = new Set(["iphone-se"]);

export function phoneTopCut(device: Pick<Device, "id" | "ua">): TopCut {
  if (NO_CUT_IDS.has(device.id)) return "none";
  if (NOTCH_IDS.has(device.id)) return "notch";
  if (device.ua?.includes("Android")) return "punch";
  return "island";
}

/** Classes for the cut-out, placed on the top edge (or the left edge when the phone is turned). */
export function topCutClasses(cut: TopCut, rotated: boolean): string | null {
  switch (cut) {
    case "none":
      return null;
    case "island":
      return rotated
        ? "top-1/2 left-2 h-20 w-[18px] -translate-y-1/2 rounded-xl bg-black"
        : "top-2 left-1/2 h-[18px] w-20 -translate-x-1/2 rounded-xl bg-black";
    case "notch":
      return rotated
        ? "top-1/2 left-0 h-[100px] w-[22px] -translate-y-1/2 rounded-r-xl bg-black"
        : "top-0 left-1/2 h-[22px] w-[100px] -translate-x-1/2 rounded-b-xl bg-black";
    case "punch":
      return rotated
        ? "top-1/2 left-2.5 size-3 -translate-y-1/2 rounded-full bg-black"
        : "top-2.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-black";
  }
}
