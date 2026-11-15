import { useEffect, useRef } from "react";

import { callBridge, onBridgeEvent } from "@/shared/bridge-client";

/**
 * "Throttle everything": the worker holds the debugger session that slows the tab's images, styles
 * and scripts; this keeps the page's side of it in step. The state itself lives with the caller,
 * because the network settings it reads are built from that state.
 */
export function useThrottleAll({
  active,
  throttling,
  setThrottling,
  networksKey,
  onStopped,
}: {
  active: boolean;
  throttling: boolean;
  setThrottling: (on: boolean) => void;
  networksKey: string;
  onStopped: (text: string) => void;
}): void {
  // The latest handler, so the effect below doesn't restart each time the caller's closure changes.
  const stoppedRef = useRef(onStopped);
  useEffect(() => {
    stoppedRef.current = onStopped;
  });

  useEffect(() => {
    if (!active) return;
    let live = true;
    const stopped = (text: string) => {
      if (!live) return;
      stoppedRef.current(text);
    };
    // The worker reports back if Chrome takes the debugger away.
    const off = onBridgeEvent((event) => {
      if (event.type === "throttle-lost") stopped(event.reason);
    });
    void callBridge({ type: "throttle-start" }).then((response) => {
      if (!live) return void callBridge({ type: "throttle-stop" });
      if (!response.ok) return stopped(response.error);
      setThrottling(true);
    });
    return () => {
      live = false;
      off();
      setThrottling(false);
      void callBridge({ type: "throttle-stop" });
    };
  }, [active, setThrottling]);

  useEffect(() => {
    if (throttling) void callBridge({ type: "throttle-update", networks: JSON.parse(networksKey) });
  }, [networksKey, throttling]);
}
