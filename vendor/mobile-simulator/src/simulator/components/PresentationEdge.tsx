import { useContext, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { RailSideContext } from "./rail-side";

const STRIP = {
  right: "inset-y-0 right-0 w-3",
  left: "inset-y-0 left-0 w-3",
  top: "inset-x-0 top-0 h-3",
  bottom: "inset-x-0 bottom-0 h-3",
};
const HOLDER = {
  right: "inset-y-0 right-0",
  left: "inset-y-0 left-0",
  top: "inset-x-0 top-0",
  bottom: "inset-x-0 bottom-0",
};
const HIDDEN = {
  right: "translate-x-full group-focus-within/edge:translate-x-0 group-hover/edge:translate-x-0",
  left: "-translate-x-full group-focus-within/edge:translate-x-0 group-hover/edge:translate-x-0",
  top: "-translate-y-full group-focus-within/edge:translate-y-0 group-hover/edge:translate-y-0",
  bottom: "translate-y-full group-focus-within/edge:translate-y-0 group-hover/edge:translate-y-0",
};

/**
 * In presentation mode the rail waits off screen, behind a thin strip along its edge, and
 * slides in while the pointer or focus is on it. It stays out while something it opened, such
 * as a panel, is showing.
 */
export function PresentationEdge({
  enabled,
  pinned,
  children,
}: {
  enabled: boolean;
  pinned: boolean;
  children: ReactNode;
}) {
  const side = useContext(RailSideContext);
  if (!enabled) return <>{children}</>;
  return (
    <div data-presentation-edge className={cn("group/edge fixed z-50", STRIP[side])}>
      <div
        className={cn(
          "absolute flex shadow-xl transition-[translate,opacity] duration-200 ease-out motion-reduce:transition-none",
          HOLDER[side],
          pinned
            ? "translate-x-0 translate-y-0 opacity-100"
            : cn(
                "opacity-0 group-focus-within/edge:opacity-100 group-hover/edge:opacity-100",
                HIDDEN[side],
              ),
        )}
      >
        {children}
      </div>
    </div>
  );
}
