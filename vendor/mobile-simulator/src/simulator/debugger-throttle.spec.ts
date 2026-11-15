import { describe, expect, it, vi } from "vitest";

import { DebuggerThrottle, cdpConditions, deviceOfUrl } from "./debugger-throttle";

type Listener = (...args: never[]) => void;

function fakeDebugger() {
  const events = new Set<Listener>();
  const detaches = new Set<Listener>();
  const sent: { sessionId?: string; method: string; params?: unknown }[] = [];
  const api = {
    attach: vi.fn(async () => undefined),
    detach: vi.fn(async () => undefined),
    sendCommand: vi.fn(async (target: { sessionId?: string }, method: string, params?: unknown) => {
      sent.push({ sessionId: target.sessionId, method, params });
      return undefined;
    }),
    onEvent: {
      addListener: (fn: Listener) => events.add(fn),
      removeListener: (fn: Listener) => events.delete(fn),
    },
    onDetach: {
      addListener: (fn: Listener) => detaches.add(fn),
      removeListener: (fn: Listener) => detaches.delete(fn),
    },
  };
  const emit = (source: object, method: string, params: object) => {
    for (const fn of events) (fn as (...a: unknown[]) => void)(source, method, params);
  };
  const attach = (sessionId: string, url: string, parent?: string, targetId = sessionId) =>
    emit({ tabId: 7, sessionId: parent }, "Target.attachedToTarget", {
      sessionId,
      targetInfo: { targetId, type: "iframe", url },
      waitingForDebugger: true,
    });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { api, sent, emit, attach, settle, detaches, events };
}

const SLOW = { offline: false, latency: 2000, download: 400, upload: 400 };

describe("cdpConditions", () => {
  it("turns kb/s into bytes a second, and leaves unlimited directions alone", () => {
    expect(cdpConditions(SLOW)).toEqual({
      offline: false,
      latency: 2000,
      downloadThroughput: 50_000,
      uploadThroughput: 50_000,
    });
    expect(cdpConditions(null)).toEqual({
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  });
});

describe("deviceOfUrl", () => {
  it("reads the device tag", () => {
    expect(deviceOfUrl("https://a.test/?__sim_device=pixel-8")).toBe("pixel-8");
    expect(deviceOfUrl("https://a.test/")).toBeNull();
    expect(deviceOfUrl("not a url")).toBeNull();
  });
});

describe("DebuggerThrottle", () => {
  async function started() {
    const fake = fakeDebugger();
    const lost = vi.fn();
    const throttle = new DebuggerThrottle(lost, fake.api as never);
    throttle.update({ "pixel-8": SLOW, "iphone-17-pro": null });
    await throttle.start(7);
    return { ...fake, throttle, lost };
  }

  it("throttles a device's frame and the frames inside it, and lets them start", async () => {
    const { sent, attach, settle } = await started();
    expect(sent[0]).toMatchObject({ method: "Target.setAutoAttach", sessionId: undefined });

    attach("s1", "https://a.test/?__sim_device=pixel-8");
    await settle();
    attach("s2", "https://ads.test/", "s1");
    await settle();
    const emulated = sent.filter((c) => c.method === "Network.emulateNetworkConditions");
    expect(emulated.map((c) => c.sessionId)).toEqual(["s1", "s2"]);
    expect(emulated[0]!.params).toMatchObject({ latency: 2000 });
    expect(sent.filter((c) => c.method === "Runtime.runIfWaitingForDebugger")).toHaveLength(2);
  });

  it("leaves frames that aren't a device's alone, but follows them", async () => {
    const { sent, attach, settle } = await started();
    attach("site", "https://website.test/");
    await settle();
    expect(sent.some((c) => c.sessionId === "site" && c.method.startsWith("Network."))).toBe(false);
    expect(sent.some((c) => c.sessionId === "site" && c.method === "Target.setAutoAttach")).toBe(
      true,
    );
  });

  it("sends only the devices whose network changed", async () => {
    const { sent, attach, settle, throttle } = await started();
    attach("a", "https://a.test/?__sim_device=pixel-8");
    attach("b", "https://a.test/?__sim_device=iphone-17-pro");
    await settle();
    sent.length = 0;
    throttle.update({ "pixel-8": SLOW, "iphone-17-pro": { ...SLOW, offline: true } });
    await settle();
    expect(sent).toEqual([
      {
        sessionId: "b",
        method: "Network.emulateNetworkConditions",
        params: { offline: true, latency: 0, downloadThroughput: 50_000, uploadThroughput: 50_000 },
      },
    ]);
  });

  it("remembers a device's frame after it moves to an untagged page", async () => {
    const { sent, attach, settle } = await started();
    attach("a", "https://a.test/?__sim_device=pixel-8", undefined, "frame-1");
    attach("a2", "https://b.test/next", undefined, "frame-1");
    await settle();
    expect(
      sent.filter((c) => c.method === "Network.emulateNetworkConditions").map((c) => c.sessionId),
    ).toEqual(["a", "a2"]);
  });

  it("reports when Chrome's bar or the user ends the session", async () => {
    const { detaches, lost, throttle, events } = await started();
    for (const fn of detaches) (fn as (...a: unknown[]) => void)({ tabId: 7 }, "canceled_by_user");
    expect(lost).toHaveBeenCalledWith("canceled_by_user");
    expect(throttle.attached).toBe(false);
    expect(events.size).toBe(0);
  });
});
