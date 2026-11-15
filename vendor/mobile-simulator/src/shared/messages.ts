import { z } from "zod";

import { cspModeSchema } from "@/shared/schemas";

// Requests travel from the popup and the simulator page to the service worker. They are parsed
// rather than trusted, so a message the worker does not know is ignored instead of half-handled.
const requestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("open-simulator"), url: z.string() }),
  z.object({ type: z.literal("get-active-url") }),
  z.object({ type: z.literal("set-csp-mode"), mode: cspModeSchema }),
  /** Lays the simulator over a website's tab, the active one unless a tab is named. */
  z.object({ type: z.literal("open-full-screen"), tabId: z.number().optional() }),
  /** Draws the inline phone in the active tab's page, allowing the site first. `full` fills the window. */
  z.object({ type: z.literal("open-inline"), layout: z.enum(["dock", "full"]).optional() }),
  /** Draws the full simulator in the active tab's page, logged in as the user is. */
  z.object({ type: z.literal("open-full-in-page") }),
  /** From the inline phone: the User-Agent rule its frame needs, before the frame loads. */
  z.object({ type: z.literal("inline-rules"), deviceId: z.string() }),
  /** From the inline phone, after a click on its Allow button: adds the page's site. */
  z.object({ type: z.literal("inline-allow") }),
  /** From the full-screen simulator as it takes itself off the page. */
  z.object({ type: z.literal("overlay-closed") }),
  /** From the simulator: a stream id for recording its own tab, where Chrome allows it. */
  z.object({ type: z.literal("tab-capture") }),
  /** From Settings: connect to the `mcp/` program now rather than at the next retry. */
  z.object({ type: z.literal("agent-connect") }),
]);

/** Sent to a tab's inline trigger script to draw the phone. */
/** Sent only by the extension, so `consented` (a click the user made) can't come from a website. */
export type InlineTabMessage = {
  __msimInline: "open";
  layout?: "dock" | "full";
  consented?: boolean;
};

/** Sent to a tab's trigger script to draw the full simulator there. Only from the extension. */
export type FullTabMessage = { __msimFull: "open"; consented: true };

export type ExtensionRequest = z.infer<typeof requestSchema>;

export type ExtensionResponse =
  { ok: true; tabId?: number; url?: string; streamId?: string } | { ok: false; error: string };

export function readRequest(raw: unknown): ExtensionRequest | null {
  const parsed = requestSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function sendRequest(request: ExtensionRequest): Promise<ExtensionResponse> {
  try {
    const response = (await chrome.runtime.sendMessage(request)) as ExtensionResponse | undefined;
    return response ?? { ok: false, error: "No response from the extension." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
