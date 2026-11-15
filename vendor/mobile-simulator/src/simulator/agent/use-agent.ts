import { currentTabId } from "../host-calls";
import { useEffect, useRef, type RefObject } from "react";

import { PRESET_DEVICES, deviceSize } from "@/shared/devices";
import { tapTargetMinimum, type TapTargetReport } from "@/shared/identity";
import { isAgentTool, parseAgentCall, type AgentArgs, type AgentImage } from "@/shared/agent-tools";
import type { Device, Settings, SimulatorState } from "@/shared/types";
import type { LogEntry } from "../devtools";
import type { Pane } from "../environments";
import { readNavReport } from "../interaction-sync";
import { captureScreens, settle } from "../screenshot/capture";
import { composeShot } from "../screenshot/compose";
import { isTimeZone, pickDevices, pickPanes } from "./match";

/** What the hook needs from the simulator, read afresh on every call. */
export type AgentContext = {
  frames: Map<string, HTMLIFrameElement>;
  panes: readonly Pane[];
  paneName: (pane: Pane) => string;
  state: SimulatorState;
  settings: Settings;
  logs: readonly LogEntry[];
  url: string;
  updateState: (recipe: (current: SimulatorState) => SimulatorState) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  navigate: (url: string) => void;
  reloadAll: () => void;
  setZoom: (zoom: number) => void;
  closePanels: () => void;
};

const PAGE_TIMEOUT_MS = 3000;
const LOAD_TIMEOUT_MS = 20_000;
let nextId = 1;

/** Asks one page to do something, and waits for its answer. */
function askPage(iframe: HTMLIFrameElement | undefined, message: object): Promise<unknown> {
  const target = iframe?.contentWindow;
  if (!target) return Promise.reject(new Error("The device's page isn't there."));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== target) return;
      const result = (
        event.data as {
          __msimAgentResult?: { id: number; ok: boolean; value?: unknown; error?: string };
        } | null
      )?.__msimAgentResult;
      if (result?.id !== id) return;
      done();
      if (result.ok) resolve(result.value);
      else reject(new Error(result.error ?? "The page couldn't do that."));
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error("The page didn't answer; it may still be loading."));
    }, PAGE_TIMEOUT_MS);
    window.addEventListener("message", onMessage);
    target.postMessage({ __msimAgent: { id, ...message } }, "*");
  });
}

/** Resolves once `count` device pages have loaded a document, or after a while regardless. */
function pagesLoaded(count: number): Promise<number> {
  return new Promise((resolve) => {
    const seen = new Set<MessageEventSource>();
    const finish = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(seen.size);
    };
    const onMessage = (event: MessageEvent) => {
      const nav = readNavReport(event.data);
      if (!nav || nav.soft || !event.source) return;
      seen.add(event.source);
      if (seen.size >= count) finish();
    };
    const timer = setTimeout(finish, LOAD_TIMEOUT_MS);
    window.addEventListener("message", onMessage);
  });
}

/** Each picked device's answer, failing only when none could do it. */
async function onEach(
  ctx: AgentContext,
  device: string | undefined,
  message: object,
): Promise<{ device: string; ok: boolean; value?: unknown; error?: string }[]> {
  const results = await Promise.all(
    pickPanes(ctx.panes, device).map(async (pane) => {
      try {
        const value = await askPage(ctx.frames.get(pane.key), message);
        return { device: ctx.paneName(pane), ok: true, ...(value === undefined ? {} : { value }) };
      } catch (error) {
        return { device: ctx.paneName(pane), ok: false, error: (error as Error).message };
      }
    }),
  );
  if (results.every((r) => !r.ok))
    throw new Error(results.map((r) => `${r.device}: ${r.error}`).join("\n"));
  return results;
}

function canvasOf(bitmap: ImageBitmap): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  return canvas;
}

function allDevices(state: SimulatorState): Device[] {
  return [...PRESET_DEVICES, ...state.customDevices];
}

function showDevices(ctx: AgentContext, devices: readonly Device[]) {
  ctx.updateState((s) => ({ ...s, visibleDeviceIds: devices.map((d) => d.id) }));
  if (devices.length > 1 && !ctx.settings.multiDevice) ctx.updateSettings({ multiDevice: true });
}

type Handlers = {
  [T in keyof AgentArgs]: (ctx: AgentContext, args: AgentArgs[T]) => Promise<unknown>;
};

const HANDLERS: Handlers = {
  async list_devices(ctx) {
    return {
      url: ctx.url,
      shown: ctx.panes.map((pane) => {
        const landscape = !!ctx.state.rotations[pane.device.id];
        return {
          id: pane.device.id,
          name: ctx.paneName(pane),
          ...deviceSize(pane.device, landscape),
          landscape,
          network: ctx.state.networks[pane.device.id] ?? "none",
        };
      }),
      available: allDevices(ctx.state).map((d) => ({
        id: d.id,
        name: d.name,
        category: d.category,
        width: d.width,
        height: d.height,
      })),
    };
  },
  async open(ctx, { url, devices }) {
    const picked = devices ? pickDevices(allDevices(ctx.state), devices) : null;
    if (picked) showDevices(ctx, picked);
    const loaded = pagesLoaded(picked?.length ?? Math.max(1, ctx.panes.length));
    ctx.navigate(url);
    const count = await loaded;
    return { url, loaded: count };
  },
  async set_devices(ctx, { devices }) {
    const picked = pickDevices(allDevices(ctx.state), devices);
    showDevices(ctx, picked);
    return { shown: picked.map((d) => d.name) };
  },
  async rotate(ctx, { device, landscape }) {
    const panes = pickPanes(ctx.panes, device);
    const next = Object.fromEntries(
      panes.map((p) => [p.device.id, landscape ?? !ctx.state.rotations[p.device.id]]),
    );
    ctx.updateState((s) => ({ ...s, rotations: { ...s.rotations, ...next } }));
    return panes.map((p) => ({ device: p.device.name, landscape: next[p.device.id] }));
  },
  async set_zoom(ctx, { zoom }) {
    ctx.setZoom(zoom === "fit" ? 0 : zoom);
    return { zoom };
  },
  async screenshot(ctx, { device, framed }) {
    const panes = pickPanes(ctx.panes, device);
    ctx.closePanels();
    await settle(300);
    const capture = await captureScreens(
      panes.map((p) => ({
        device: p.device,
        rotated: !!ctx.state.rotations[p.device.id],
        key: p.key,
      })),
    );
    const images: AgentImage[] = [];
    for (const screen of capture.screens) {
      const canvas = framed
        ? await composeShot(
            [screen],
            ctx.settings.screenshot,
            ctx.state.frameColors,
            ctx.state.frameTints,
            ctx.settings.watermark,
          )
        : canvasOf(screen.bitmap);
      screen.bitmap.close();
      const pane = panes.find((p) => p.key === (screen.key ?? screen.device.id));
      images.push({
        device: pane ? ctx.paneName(pane) : screen.device.name,
        mimeType: "image/png",
        data: canvas.toDataURL("image/png").split(",")[1] ?? "",
      });
    }
    return { images, skipped: capture.skipped };
  },
  async get_console(ctx, { device, level, limit }) {
    const panes = pickPanes(ctx.panes, device);
    const names = new Map(panes.map((p) => [p.key, ctx.paneName(p)]));
    return ctx.logs
      .filter((l) => names.has(l.deviceId) && (!level || l.level === level))
      .slice(-(limit ?? 100))
      .map((l) => ({ device: names.get(l.deviceId), level: l.level, text: l.text, at: l.at }));
  },
  async get_page_errors(ctx, { device }) {
    return HANDLERS.get_console(ctx, { device, level: "error", limit: 500 });
  },
  async click(ctx, { selector, device }) {
    return onEach(ctx, device, { op: "click", selector });
  },
  async type(ctx, { selector, text, device }) {
    return onEach(ctx, device, { op: "type", selector, text });
  },
  async scroll(ctx, { to, device }) {
    return onEach(ctx, device, { op: "scroll", to });
  },
  async navigate(ctx, { url }) {
    const loaded = pagesLoaded(Math.max(1, ctx.panes.length));
    ctx.navigate(url);
    return { url, loaded: await loaded };
  },
  async reload(ctx) {
    const loaded = pagesLoaded(Math.max(1, ctx.panes.length));
    ctx.reloadAll();
    return { loaded: await loaded };
  },
  async set_network(ctx, { preset, device }) {
    const panes = pickPanes(ctx.panes, device);
    ctx.updateState((s) => ({
      ...s,
      networks: { ...s.networks, ...Object.fromEntries(panes.map((p) => [p.device.id, preset])) },
    }));
    return panes.map((p) => ({ device: p.device.name, network: preset }));
  },
  async set_location(ctx, { mode, latitude, longitude, accuracy }) {
    const { region } = ctx.settings;
    if (mode === "here" && (latitude === undefined || longitude === undefined)) {
      throw new Error("A place needs a latitude and a longitude.");
    }
    const geo = {
      ...region.geo,
      mode,
      ...(latitude === undefined ? {} : { latitude }),
      ...(longitude === undefined ? {} : { longitude }),
      ...(accuracy === undefined ? {} : { accuracy }),
    };
    ctx.updateSettings({ region: { ...region, geo } });
    return geo;
  },
  async set_region(ctx, { language, timeZone }) {
    if (timeZone && !isTimeZone(timeZone)) throw new Error(`“${timeZone}” isn't a time zone.`);
    const region = {
      ...ctx.settings.region,
      ...(language === undefined ? {} : { language }),
      ...(timeZone === undefined ? {} : { timeZone }),
    };
    ctx.updateSettings({ region });
    return { language: region.language, timeZone: region.timeZone };
  },
  async tap_targets(ctx, { device }) {
    return Promise.all(
      pickPanes(ctx.panes, device).map(async (pane) => {
        const target = ctx.frames.get(pane.key)?.contentWindow;
        const min = tapTargetMinimum(pane.device, ctx.settings.tapTargetSize);
        const report = await new Promise<TapTargetReport | null>((resolve) => {
          const onMessage = (event: MessageEvent) => {
            if (event.source !== target) return;
            const data = (event.data as { __msimTargets?: TapTargetReport } | null)?.__msimTargets;
            if (data && typeof data === "object" && data.min === min) finish(data);
          };
          const finish = (value: TapTargetReport | null) => {
            clearTimeout(timer);
            window.removeEventListener("message", onMessage);
            resolve(value);
          };
          const timer = setTimeout(() => finish(null), PAGE_TIMEOUT_MS);
          window.addEventListener("message", onMessage);
          target?.postMessage({ __msimTargets: min }, "*");
        });
        // The outlines stay only when the user has them on.
        if (!ctx.settings.tapTargets) target?.postMessage({ __msimTargets: 0 }, "*");
        return { device: ctx.paneName(pane), min, report };
      }),
    );
  },
  async inspect(ctx, { selector, device }) {
    return onEach(ctx, device, { op: "inspect", selector });
  },
};

/** Runs one tool call against the simulator's current state. */
export async function runAgentCall(
  ctx: AgentContext,
  tool: string,
  args: unknown,
): Promise<unknown> {
  if (tool === "ping") return { ok: true };
  if (!isAgentTool(tool)) throw new Error(`No tool is called ${tool}.`);
  const parsed = parseAgentCall(tool, args);
  if (!parsed.ok) throw new Error(parsed.error);
  return (HANDLERS[tool] as (ctx: AgentContext, args: unknown) => Promise<unknown>)(
    ctx,
    parsed.args,
  );
}

/**
 * Answers the service worker's calls from AI agents, in the simulator tab only; the side
 * panel and the full-screen simulator over a page don't take them.
 */
export function useAgent(enabled: boolean, context: RefObject<AgentContext>) {
  const tabId = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    void currentTabId().then((id) => (tabId.current = id));
    const onMessage = (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response: unknown) => void,
    ) => {
      const call = (
        message as { __msimAgentCall?: { tabId?: unknown; tool?: unknown; args?: unknown } } | null
      )?.__msimAgentCall;
      // Only the service worker sends these: it has no tab.
      if (!call || sender.id !== chrome.runtime.id || sender.tab) return false;
      if (tabId.current === null || call.tabId !== tabId.current) return false;
      runAgentCall(context.current, String(call.tool), call.args)
        .then((value) => sendResponse({ ok: true, value }))
        .catch((error: unknown) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      return true;
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, [enabled, context]);
}
