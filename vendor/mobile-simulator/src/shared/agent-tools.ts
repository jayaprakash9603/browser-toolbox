import { z } from "zod";

// The tools an AI agent gets. The `mcp/` program offers them with these descriptions and
// argument shapes, and the simulator parses each call with the same shapes before acting.

const device = z
  .string()
  .max(120)
  .optional()
  .describe(
    "A device shown in the simulator, by id (`iphone-17-pro`) or name (`iPhone 17 Pro`). Leave out for every device shown.",
  );
const selector = z.string().min(1).max(500).describe("A CSS selector; the first match is used.");

export const AGENT_TOOLS = {
  list_devices: {
    description:
      "Lists the devices shown in the simulator (with their size, rotation, network and the page's address) and every device that can be shown.",
    args: {},
  },
  open: {
    description:
      "Opens a page in the simulator, opening the simulator if it isn't open. Optionally picks the devices to show it on.",
    args: {
      url: z.string().min(1).max(2000).describe("The page's address."),
      devices: z
        .array(z.string().max(120))
        .max(12)
        .optional()
        .describe("Device ids or names to show, replacing those shown now."),
    },
  },
  set_devices: {
    description: "Picks the devices the simulator shows, by id or name.",
    args: { devices: z.array(z.string().max(120)).min(1).max(12) },
  },
  rotate: {
    description: "Turns devices to landscape or portrait.",
    args: {
      device,
      landscape: z.boolean().optional().describe("Leave out to turn them the other way."),
    },
  },
  set_zoom: {
    description: "Zooms the simulator, from 0.25 to 2, or `fit` to fit the window.",
    args: { zoom: z.union([z.number().min(0.25).max(2), z.literal("fit")]) },
  },
  screenshot: {
    description:
      "A PNG of each device's screen. With `framed`, drawn in its device frame on the screenshot background the user picked.",
    args: { device, framed: z.boolean().optional() },
  },
  get_console: {
    description: "What the pages logged to the console, newest last.",
    args: {
      device,
      level: z.enum(["log", "info", "warn", "error", "debug"]).optional(),
      limit: z.number().int().min(1).max(500).optional().describe("Defaults to 100."),
    },
  },
  get_page_errors: {
    description: "Errors the pages threw or logged, newest last.",
    args: { device },
  },
  click: {
    description: "Clicks an element in the pages, as a tap would.",
    args: { selector, device },
  },
  type: {
    description:
      "Puts text in a field (input, textarea or select), replacing what's there, as typing would.",
    args: { selector, text: z.string().max(10_000), device },
  },
  scroll: {
    description: "Scrolls the pages to a point (0 is the top, 1 the bottom) or to an element.",
    args: { to: z.union([z.number().min(0).max(1), selector]), device },
  },
  navigate: {
    description: "Loads an address in every device.",
    args: { url: z.string().min(1).max(2000) },
  },
  reload: { description: "Reloads every device.", args: {} },
  set_network: {
    description: "Slows a device's network or takes it offline.",
    args: {
      preset: z.enum(["none", "fast-4g", "slow-4g", "3g", "slow-3g", "offline", "custom"]),
      device,
    },
  },
  set_location: {
    description:
      "What geolocation tells the pages: a place, a refusal, no position, or the real one (`off`).",
    args: {
      mode: z.enum(["here", "denied", "unavailable", "off"]),
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
      accuracy: z.number().min(1).max(100_000).optional(),
    },
  },
  set_region: {
    description:
      "The language (`fr-FR`) and time zone (`Europe/Paris`) the pages see; an empty string is the computer's own.",
    args: {
      language: z
        .string()
        .max(35)
        .regex(/^([A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*)?$/)
        .optional(),
      timeZone: z.string().max(64).optional(),
    },
  },
  tap_targets: {
    description: "Buttons and links too small to tap comfortably on each device.",
    args: { device },
  },
  inspect: {
    description: "An element's box and main computed styles on each device.",
    args: { selector, device },
  },
} as const;

export type AgentToolName = keyof typeof AGENT_TOOLS;

type ArgsOf<T extends AgentToolName> = z.infer<z.ZodObject<(typeof AGENT_TOOLS)[T]["args"]>>;
export type AgentArgs = { [T in AgentToolName]: ArgsOf<T> };

/** The tool's arguments when they're right for it, or the reason they aren't. */
export function parseAgentCall<T extends AgentToolName>(
  tool: T,
  args: unknown,
): { ok: true; args: AgentArgs[T] } | { ok: false; error: string } {
  const parsed = z
    .object(AGENT_TOOLS[tool].args)
    .strict()
    .safeParse(args ?? {});
  if (parsed.success) return { ok: true, args: parsed.data as AgentArgs[T] };
  return { ok: false, error: z.prettifyError(parsed.error) };
}

export function isAgentTool(name: unknown): name is AgentToolName {
  return typeof name === "string" && Object.hasOwn(AGENT_TOOLS, name);
}

/** What the simulator answers a screenshot with. */
export type AgentImage = { device: string; mimeType: "image/png"; data: string };
