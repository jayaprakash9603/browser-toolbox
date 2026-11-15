import { z } from "zod";

import { DEFAULT_AGENT_PORT } from "@/shared/agent-protocol";
import { DEFAULT_VISIBLE_IDS } from "@/shared/devices";
import { DEFAULT_INLINE_HOSTS } from "@/shared/inline";

export const deviceCategorySchema = z.enum(["phone", "tablet", "watch", "desktop", "custom"]);

export const deviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  width: z.number(),
  height: z.number(),
  dpr: z.number(),
  category: deviceCategorySchema,
  ua: z.string().nullable(),
  /** A circular screen, as on a Galaxy Watch. */
  round: z.boolean().optional(),
  /** The screen folds down the middle, as on an open Galaxy Z Fold. */
  hinge: z.boolean().optional(),
});

export const presetSchema = z.object({
  id: z.string(),
  name: z.string(),
  deviceIds: z.array(z.string()),
});

export const themeChoiceSchema = z.enum(["system", "light", "dark"]);
export const colorSchemeSchema = z.enum(["auto", "light", "dark"]);
/** `strip` removes CSP and X-Frame-Options, `xfo-only` keeps the site's CSP, `off` changes nothing. */
export const cspModeSchema = z.enum(["strip", "xfo-only", "off"]);

export const shotFormatSchema = z.enum(["png", "jpeg", "webp"]);
export const shotRatioSchema = z.enum(["auto", "1:1", "9:16", "4:5", "16:9"]);
export const recordRatioSchema = z.enum(["auto", "16:9", "4:3", "1:1", "9:16", "custom"]);

export const watermarkPositionSchema = z.enum([
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "center",
  "tiled",
]);

/** Text or a logo laid over screenshots and recordings. */
export const watermarkSchema = z.object({
  kind: z.enum(["none", "text", "image"]).catch("none"),
  text: z.string().max(80).catch(""),
  /** A small PNG data URL; empty when no logo has been picked. */
  image: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,|^$/)
    .catch(""),
  position: watermarkPositionSchema.catch("bottom-right"),
  /** Percent. */
  opacity: z.number().min(5).max(100).catch(60),
  /** The mark's height, as a percentage of the picture's shorter side. */
  size: z.number().min(2).max(30).catch(6),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .catch("#ffffff"),
  screenshots: z.boolean().catch(true),
  recordings: z.boolean().catch(true),
});

/** How the caption and the device labels under each device are written. */
export const textStyleSchema = z.object({
  font: z.enum(["system", "serif", "mono", "rounded"]).catch("system"),
  /** Percent of the usual size. */
  size: z.number().min(50).max(200).catch(100),
  weight: z.enum(["400", "600", "800"]).catch("600"),
  /** Empty picks dark or light text for the background. */
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$|^$/i)
    .catch(""),
  opacity: z.number().min(10).max(100).catch(90),
  place: z.enum(["below", "above"]).catch("below"),
});

/** How screenshots are dressed up, remembered from one screenshot to the next. */
export const screenshotSettingsSchema = z.object({
  format: shotFormatSchema.catch("png"),
  /** A gradient's id from the screenshot backgrounds, `solid` or `none`. */
  background: z.string().catch("violet"),
  solidColor: z.string().catch("#f4f4f5"),
  /** Space around the devices, as a percentage of their longer side. */
  padding: z.number().min(0).max(40).catch(10),
  /** 0 is no shadow at all. */
  shadow: z.number().min(0).max(100).catch(50),
  ratio: shotRatioSchema.catch("auto"),
  caption: z.boolean().catch(false),
  captionText: z.string().catch(""),
  frame: z.boolean().catch(true),
  /** Each device's name and size, or its own text, under or over it. */
  labels: z.boolean().catch(false),
  /** Text in place of a device's name and size, by device id. */
  labelTexts: z.record(z.string(), z.string().max(80)).catch({}),
  textStyle: textStyleSchema.catch(() => textStyleSchema.parse({})),
});

/** The parts of a screenshot's look a saved style keeps; not the words or the format. */
export const shotLookSchema = screenshotSettingsSchema
  .pick({
    background: true,
    solidColor: true,
    padding: true,
    shadow: true,
    ratio: true,
    frame: true,
    labels: true,
    textStyle: true,
  })
  .extend({ watermark: watermarkSchema });

export const shotStyleSchema = z.object({
  name: z.string().min(1).max(40),
  look: shotLookSchema,
});

/** How screen recordings are made, remembered from one recording to the next. */
export const recordingSettingsSchema = z.object({
  /** Seconds counted down before recording starts; 0 starts straight away. */
  countdown: z.union([z.literal(0), z.literal(3), z.literal(5)]).catch(3),
  microphone: z.boolean().catch(false),
  /** `frame` keeps the device's frame in the video, `screen` keeps only what's on its screen. */
  crop: z.enum(["frame", "screen"]).catch("frame"),
  /** A wallpaper's id, `solid`, or `none` for the stage as it is. */
  backdrop: z.string().catch("none"),
  backdropColor: z.string().catch("#f4f4f5"),
  /** The video's shape; `auto` is the shape of what is recorded, `custom` the box drawn. */
  ratio: recordRatioSchema.catch("auto"),
  /** The custom box's edges, in pixels beyond the devices on each side. */
  customBox: z
    .object({ left: z.number(), top: z.number(), right: z.number(), bottom: z.number() })
    .catch({ left: 80, top: 80, right: 80, bottom: 80 }),
  /** Percentages: the devices' shadow, the backdrop's blur, and the devices' size in the video. */
  shadow: z.number().min(0).max(100).catch(60),
  blur: z.number().min(0).max(100).catch(0),
  size: z.number().min(40).max(100).catch(100),
  /** The cursor drawn into the video, or `none`. */
  cursor: z.string().catch("arrow"),
  /** The webcam in a round bubble in the video's corner. */
  camera: z.boolean().catch(false),
  /** Which camera and microphone; empty for the default one. */
  cameraId: z.string().catch(""),
  microphoneId: z.string().catch(""),
  quality: z.enum(["good", "high", "best"]).catch("high"),
  /** Minutes without a click, key, scroll or pointer move before a recording stops; 0 never. */
  stopAfterIdle: z
    .union([z.literal(0), z.literal(1), z.literal(2), z.literal(5), z.literal(10)])
    .catch(2),
});

/** The phone drawn inside a website's own page, opened with `#mobile-sim` in its address. */
export const inlineSettingsSchema = z.object({
  enabled: z.boolean().catch(true),
  /** Hosts the page may open it on; `*.test` covers every host under `test`. */
  hosts: z.array(z.string()).catch(() => [...DEFAULT_INLINE_HOSTS]),
});

// Every field falls back on its own, so a stored value from an older release, or one that was
// edited by hand, costs that one field rather than the whole object.
export const settingsSchema = z.object({
  theme: themeChoiceSchema.catch("system"),
  /**
   * Where the simulator opens: a tab of its own, in place of the page it was opened from, or
   * full screen over that page, where recording needs no share prompt. Stored apart from the
   * older `openIn`, so everyone starts over the page once.
   */
  openMode: z.enum(["new-tab", "same-tab", "over-page"]).catch("over-page"),
  syncScroll: z.boolean().catch(true),
  /** In the side panel, scrolls the devices with the page in the tab it follows, both ways. */
  syncTabScroll: z.boolean().catch(false),
  /** Scroll sync keeps the same section at the top, or the same share of the way down. */
  scrollSyncMode: z.enum(["section", "percent"]).catch("section"),
  /** With several devices, a click in one is repeated in the others. */
  syncClicks: z.boolean().catch(true),
  /** With several devices, typing and ticking in one is repeated in the others. */
  syncInput: z.boolean().catch(true),
  /** With several devices, opening a page in one opens it in the others. */
  syncNavigation: z.boolean().catch(true),
  /** 0 fits the devices to the window; anything else is a fixed scale. */
  zoom: z.number().nonnegative().catch(0),
  /** Off shows one device at a time; on lays every picked device out side by side. */
  multiDevice: z.boolean().catch(false),
  spoofUA: z.boolean().catch(true),
  /** Phones and tablets get a fingertip cursor and scroll by dragging. */
  touchMode: z.boolean().catch(true),
  /** Phones and tablets bring up their own keyboard when a text field takes focus. */
  keyboard: z.boolean().catch(true),
  bezelMode: z.boolean().catch(true),
  /** The clock, signal and battery across the top of phones and tablets. */
  statusBar: z.boolean().catch(true),
  /** The bar along the bottom of the screen on phones and tablets without a home button. */
  homeIndicator: z.boolean().catch(true),
  /** Safari's or Chrome's address bar and toolbar around the page, as on the real phone. */
  browserChrome: z.boolean().catch(false),
  compactView: z.boolean().catch(false),
  /** How several devices are laid out: wrapping rows, one row, one column, or one big. */
  layout: z.enum(["wrap", "row", "column", "focus"]).catch("wrap"),
  /** The Tailwind breakpoint each device's width falls in, beside its name. */
  breakpoints: z.boolean().catch(true),
  /** Pixel rulers along the top and left of each screen. */
  rulers: z.boolean().catch(false),
  /** Spacing of the grid laid over each screen, in CSS pixels; 0 is no grid. */
  gridSize: z.union([z.literal(0), z.literal(4), z.literal(8), z.literal(16)]).catch(0),
  /** Outlines buttons and links too small to tap comfortably. */
  tapTargets: z.boolean().catch(false),
  /** The smallest comfortable target in CSS pixels; 0 is the device's own guidance. */
  tapTargetSize: z.union([z.literal(0), z.literal(24), z.literal(44), z.literal(48)]).catch(0),
  /**
   * Pages that ask for `viewport-fit=cover` draw under the status bar and get the device's
   * `env(safe-area-inset-*)`; `always` does it for every page, `off` for none.
   */
  safeArea: z.enum(["auto", "always", "off"]).catch("auto"),
  /** Shades the areas a page should keep its content out of. */
  safeAreaGuides: z.boolean().catch(false),
  /**
   * Slows images, styles and scripts too, through Chrome's debugger. Needs the optional
   * `debugger` permission.
   */
  throttleAll: z.boolean().catch(false),
  /** What dragging past the top or bottom of a page does; `auto` follows the device. */
  overscroll: z.enum(["auto", "bounce", "stretch", "none"]).catch("auto"),
  /** Pulling down at the top reloads, on Android and in the iPhone's browser bars. */
  pullToRefresh: z.boolean().catch(true),
  /** The speeds the Custom network preset uses. */
  customNetwork: z
    .object({
      latency: z.number().int().min(0).max(60_000).catch(400),
      download: z.number().int().min(0).max(1_000_000).catch(1000),
      upload: z.number().int().min(0).max(1_000_000).catch(500),
    })
    .catch({ latency: 400, download: 1000, upload: 500 }),
  /** The language, time zone and location every device's page sees. */
  region: z
    .object({
      language: z
        .string()
        .max(35)
        .regex(/^([A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*)?$/)
        .catch(""),
      timeZone: z.string().max(64).catch(""),
      geo: z
        .object({
          mode: z.enum(["off", "here", "denied", "unavailable"]).catch("off"),
          latitude: z.number().min(-90).max(90).catch(0),
          longitude: z.number().min(-180).max(180).catch(0),
          accuracy: z.number().min(1).max(100_000).catch(20),
          moving: z.boolean().catch(false),
        })
        .catch({ mode: "off", latitude: 0, longitude: 0, accuracy: 20, moving: false }),
    })
    .catch({
      language: "",
      timeZone: "",
      geo: { mode: "off", latitude: 0, longitude: 0, accuracy: 20, moving: false },
    }),
  /** Lets the `mcp/` program connect, once paired, so AI agents can drive the simulator. */
  agents: z
    .object({
      enabled: z.boolean().catch(false),
      port: z.number().int().min(1024).max(65535).catch(DEFAULT_AGENT_PORT),
    })
    .catch({ enabled: false, port: DEFAULT_AGENT_PORT }),
  /** Off hides the page's scrollbars, as a phone does; on keeps them. */
  nativeScrollbars: z.boolean().catch(false),
  /** Shown first each time the simulator opens; empty keeps the last devices. */
  defaultDeviceId: z.string().max(100).catch(""),
  /** The charge the status bar's battery shows, in percent. */
  batteryLevel: z.number().int().min(1).max(100).catch(100),
  /** "HH:MM" pins the status bar's clock; empty follows the real time. */
  forcedTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/)
    .catch(""),
  /** Shown in the browser bars in place of the real address; empty shows the real one. */
  displayUrl: z.string().max(500).catch(""),
  /** Pages with a web app manifest are shown as an installed app, without browser bars. */
  detectPwa: z.boolean().catch(true),
  /** The colour behind the devices; empty follows the theme. */
  stageBackground: z
    .string()
    .regex(/^#[0-9a-f]{6}$|^$/i)
    .catch(""),
  /** The rail hides until the pointer comes to its edge. */
  presentation: z.boolean().catch(false),
  /** The window edge the rail runs along. */
  toolbarSide: z.enum(["right", "left", "top", "bottom"]).catch("right"),
  forceColorScheme: colorSchemeSchema.catch("auto"),
  cspMode: cspModeSchema.catch("strip"),
  screenshot: screenshotSettingsSchema.catch(() => screenshotSettingsSchema.parse({})),
  watermark: watermarkSchema.catch(() => watermarkSchema.parse({})),
  /** Screenshot looks saved by name, so a team's look can be picked again. */
  shotStyles: z.array(shotStyleSchema).max(12).catch([]),
  recording: recordingSettingsSchema.catch(() => recordingSettingsSchema.parse({})),
  inline: inlineSettingsSchema.catch(() => inlineSettingsSchema.parse({})),
});

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

export const frameTintSchema = z.object({ from: hexColor, to: hexColor });

/** How a device's design overlay sits over its screen. The image itself is stored apart. */
export const overlaySchema = z.object({
  visible: z.boolean().catch(true),
  opacity: z.number().min(0).max(1).catch(0.5),
  /** Shows only where the page and the design differ. */
  difference: z.boolean().catch(false),
  x: z.number().catch(0),
  y: z.number().catch(0),
});

export const simulatorStateSchema = z.object({
  url: z.string().catch(""),
  /** Addresses opened from the Page panel, newest first. */
  recentUrls: z.array(z.string()).catch([]),
  visibleDeviceIds: z.array(z.string()).catch(() => [...DEFAULT_VISIBLE_IDS]),
  rotations: z.record(z.string(), z.boolean()).catch({}),
  /** The frame colour picked for each device, by device id. */
  frameColors: z.record(z.string(), z.string()).catch({}),
  /** A gradient laid over a device's frame colour, by device id. */
  frameTints: z.record(z.string(), frameTintSchema).catch({}),
  /** The network preset each device's page is on, by device id; missing is unthrottled. */
  networks: z.record(z.string(), z.string()).catch({}),
  /** The host a phone reaches a local site on (`192.168.1.20:5173`), by the site's origin. */
  qrHosts: z.record(z.string(), z.string()).catch({}),
  /** Sites remembered for comparing, as origins. */
  environments: z.array(z.string()).catch([]),
  /** The remembered sites shown side by side; two or more turns comparing on. */
  compareOrigins: z.array(z.string()).catch([]),
  /** Design overlays by device id. */
  overlays: z.record(z.string(), overlaySchema).catch({}),
  /** The device shown big in the focus layout, by pane key. */
  focusKey: z.string().nullable().catch(null),
  customDevices: z.array(deviceSchema).catch([]),
  presets: z.array(presetSchema).catch([]),
  /** True once the starter presets have been seeded, so deleting them all sticks. */
  presetsInitialized: z.boolean().catch(false),
});
