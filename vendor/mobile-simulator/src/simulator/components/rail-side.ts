import { createContext } from "react";
import type { Placement } from "tippy.js";

import type { Settings } from "@/shared/types";

export type RailSide = Settings["toolbarSide"];

/** The window edge the rail runs along. */
export const RailSideContext = createContext<RailSide>("right");

/** Tooltips on the rail open away from its edge. */
export const TIP_PLACEMENT: Record<RailSide, Placement> = {
  right: "left",
  left: "right",
  top: "bottom",
  bottom: "top",
};

/** The rail's thickness, in rem. */
export const RAIL_SIZE = 3.5;

/**
 * Room the rail takes on each edge, as CSS variables, so floating panels and bars keep clear of
 * it: `--rail-left`, `--rail-right`, `--rail-top` and `--rail-bottom`.
 */
export function railInsets(side: RailSide): Record<string, string> {
  const edges = ["left", "right", "top", "bottom"] as const;
  return Object.fromEntries(
    edges.map((edge) => [`--rail-${edge}`, edge === side ? `${RAIL_SIZE}rem` : "0px"]),
  );
}
