import { SIM_PARAM } from "@/shared/constants";
import type { NetworkConditions } from "@/shared/network";

type DebuggerApi = Pick<
  typeof chrome.debugger,
  "attach" | "detach" | "sendCommand" | "onEvent" | "onDetach"
>;

type AttachedParams = {
  sessionId: string;
  targetInfo: { targetId: string; type: string; url: string };
  waitingForDebugger: boolean;
};

const PROTOCOL_VERSION = "1.3";
const AUTO_ATTACH = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true };

/** `Network.emulateNetworkConditions` for a network; -1 leaves a direction unthrottled. */
export function cdpConditions(network: NetworkConditions | null) {
  return {
    offline: !!network?.offline,
    latency: network && !network.offline ? network.latency : 0,
    downloadThroughput: network?.download ? (network.download * 1000) / 8 : -1,
    uploadThroughput: network?.upload ? (network.upload * 1000) / 8 : -1,
  };
}

/** The device a frame's address was tagged for, if it was. */
export function deviceOfUrl(url: string): string | null {
  try {
    return new URL(url).searchParams.get(SIM_PARAM) || null;
  } catch {
    return null;
  }
}

/**
 * Slows everything each device's page loads, images and scripts included, through Chrome's
 * debugger: it follows every frame in the tab and gives a device's frame, and the frames inside
 * it, that device's network. Frames are told apart by the device tag in their first address.
 */
export class DebuggerThrottle {
  private tabId: number | null = null;
  /** Child session → the device it belongs to, or null for frames that aren't a device's. */
  private readonly sessions = new Map<string, string | null>();
  /** Kept by frame, so a device's frame stays its own after it navigates to an untagged page. */
  private readonly targets = new Map<string, string>();
  private networks: Readonly<Record<string, NetworkConditions | null>> = {};

  constructor(
    private readonly onLost: (reason: string) => void,
    private readonly api: DebuggerApi = chrome.debugger,
  ) {}

  get attached(): boolean {
    return this.tabId !== null;
  }

  async start(tabId: number): Promise<void> {
    if (this.tabId === tabId) return;
    await this.stop();
    await this.api.attach({ tabId }, PROTOCOL_VERSION);
    this.tabId = tabId;
    this.api.onEvent.addListener(this.handleEvent);
    this.api.onDetach.addListener(this.handleDetach);
    await this.api.sendCommand({ tabId }, "Target.setAutoAttach", AUTO_ATTACH);
  }

  async stop(): Promise<void> {
    const tabId = this.tabId;
    if (tabId === null) return;
    this.forget();
    await this.api.detach({ tabId }).catch(() => undefined);
  }

  update(networks: Readonly<Record<string, NetworkConditions | null>>): void {
    const changed = Object.keys({ ...this.networks, ...networks }).filter(
      (id) => JSON.stringify(this.networks[id] ?? null) !== JSON.stringify(networks[id] ?? null),
    );
    this.networks = networks;
    for (const [sessionId, deviceId] of this.sessions) {
      if (deviceId && changed.includes(deviceId)) void this.emulate(sessionId, deviceId);
    }
  }

  private forget() {
    this.api.onEvent.removeListener(this.handleEvent);
    this.api.onDetach.removeListener(this.handleDetach);
    this.tabId = null;
    this.sessions.clear();
    this.targets.clear();
  }

  /** To a child session, or to the tab itself with no `sessionId`. */
  private send(
    sessionId: string | undefined,
    method: string,
    params?: Record<string, unknown>,
  ): Promise<object | undefined> {
    if (this.tabId === null) return Promise.resolve(undefined);
    return this.api
      .sendCommand({ tabId: this.tabId, sessionId }, method, params)
      .catch(() => undefined);
  }

  private emulate(sessionId: string, deviceId: string) {
    return this.send(
      sessionId,
      "Network.emulateNetworkConditions",
      cdpConditions(this.networks[deviceId] ?? null),
    );
  }

  private readonly handleEvent = (
    source: chrome.debugger.DebuggerSession,
    method: string,
    params?: object,
  ) => {
    if (source.tabId !== this.tabId) return;
    if (method === "Target.attachedToTarget") void this.adopt(source, params as AttachedParams);
    else if (method === "Target.detachedFromTarget") {
      this.sessions.delete((params as { sessionId: string }).sessionId);
    }
  };

  private async adopt(source: chrome.debugger.DebuggerSession, attached: AttachedParams) {
    const { sessionId, targetInfo, waitingForDebugger } = attached;
    const parent = source.sessionId ? (this.sessions.get(source.sessionId) ?? null) : null;
    const deviceId =
      this.targets.get(targetInfo.targetId) ??
      deviceOfUrl(targetInfo.url) ??
      (targetInfo.type === "iframe"
        ? await this.ownerDevice(source.sessionId, targetInfo)
        : null) ??
      parent;
    if (deviceId) this.targets.set(targetInfo.targetId, deviceId);
    this.sessions.set(sessionId, deviceId);

    if (targetInfo.type === "iframe" || targetInfo.type === "page") {
      await this.send(sessionId, "Target.setAutoAttach", AUTO_ATTACH);
      if (deviceId) {
        await this.send(sessionId, "Network.enable");
        await this.emulate(sessionId, deviceId);
      }
    }
    if (waitingForDebugger) await this.send(sessionId, "Runtime.runIfWaitingForDebugger");
  }

  /**
   * A frame made after the debugger attached has no address yet, so the tag is read from the
   * `src` of its `<iframe>` in the parent instead.
   */
  private async ownerDevice(
    parentSession: string | undefined,
    { targetId }: AttachedParams["targetInfo"],
  ): Promise<string | null> {
    const owner = (await this.send(parentSession, "DOM.getFrameOwner", { frameId: targetId })) as
      { backendNodeId?: number } | undefined;
    if (!owner?.backendNodeId) return null;
    const described = (await this.send(parentSession, "DOM.describeNode", {
      backendNodeId: owner.backendNodeId,
    })) as { node?: { attributes?: string[] } } | undefined;
    const attributes = described?.node?.attributes ?? [];
    const at = attributes.indexOf("src");
    return at >= 0 && at % 2 === 0 ? deviceOfUrl(attributes[at + 1] ?? "") : null;
  }

  private readonly handleDetach = (source: chrome.debugger.Debuggee, reason: string) => {
    if (source.tabId !== this.tabId) return;
    this.forget();
    this.onLost(reason);
  };
}
