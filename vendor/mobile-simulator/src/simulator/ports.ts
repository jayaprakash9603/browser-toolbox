import type { Settings, SimulatorState } from "@/shared/types";
import type { BridgeEvent, BridgeRequest, BridgeResponse } from "@/shared/bridge";

/**
 * The seams between the simulator's core and the host it runs in (the extension page, or the
 * in-page host inside a website's tab). The core only talks to these; each host provides them.
 * Plan: IN_PAGE_SIMULATOR_PLAN.md, section 10.1.
 */

/** Saved settings and state. Both hosts can read and write chrome.storage.local. */
export interface StoragePort {
  readSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  readState(): Promise<SimulatorState>;
  saveState(state: SimulatorState): Promise<void>;
}

/** Where the simulator is and what it was opened over. */
export interface LocationPort {
  /** The page the simulator shows first, if the host knows it. */
  readonly initialUrl: string | null;
  /** Where "back" goes when the simulator closes, if the host knows it. */
  readonly returnUrl: string | null;
}

/** How the simulator is shown. The in-page host is always "inpage". */
export type HostMode = "tab" | "panel" | "overlay" | "inpage";

export interface ModePort {
  readonly mode: HostMode;
}

/**
 * Privileged calls and events. The extension page talks to the background worker directly; the
 * in-page host talks to it through its content script. Either way the request shape is the same.
 */
export interface BridgePort {
  request<R extends BridgeRequest>(request: R): Promise<BridgeResponse<R>>;
  subscribe(listener: (event: BridgeEvent) => void): () => void;
}

/** Everything a host gives the simulator core. */
export interface SimulatorPorts {
  storage: StoragePort;
  location: LocationPort;
  mode: ModePort;
  bridge: BridgePort;
}
