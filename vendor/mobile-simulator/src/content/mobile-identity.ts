/**
 * Runs in the page's own world at document_start in every frame, registered by the service
 * worker. It only wakes up in a simulator device frame, which the simulator marks through the
 * iframe's `name`, and there:
 *
 * - gives the page's scripts the device's identity: user agent, platform, touch points, screen
 *   size, pixel ratio and touch pointer media queries. The request header is set separately by
 *   the dynamic rules, and CSS media queries keep the real pointer.
 * - in touch mode, draws a fingertip cursor and scrolls by dragging, with momentum on release.
 * - passes the simulator's shortcut keys up while the page has focus.
 * - reports text fields taking focus for the on-screen keyboard, and types its keys.
 * - hides scrollbars, reports scroll position for sync, and the page's top colour for the
 *   status bar.
 * - slows the page's requests or takes it offline, and gives it another language, time zone
 *   and location.
 *
 * It is bundled on its own, so it may only import modules that import nothing themselves.
 */

import { transferMs, type NetworkConditions } from "../shared/network";
import { languageList, routePoint, type GeoSetting, type RegionIdentity } from "../shared/region";
import { scrollReport, scrollTopFor } from "../shared/section-anchor";
import {
  DOUBLE_TAP_ZOOM,
  NO_ZOOM,
  clampZoom,
  zoomAround,
  zoomLimits,
  type Zoom,
} from "../simulator/gestures";
import {
  dateString,
  fromWallClock,
  fullString,
  isTimeZone,
  readsAsLocal,
  timeString,
  zoneOffset,
} from "../shared/zone-time";

type Platform = "ios" | "ipad" | "android" | "android-tablet";

// Mirrors FrameIdentity in src/shared/identity.ts.
type Identity = {
  ua: string | null;
  platform: Platform | null;
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
  scrollbars: boolean;
  network?: NetworkConditions | null;
  region?: RegionIdentity | null;
};

const PREFIX = "__msim:";

function readIdentity(): Identity | null {
  if (window === window.top || !window.name.startsWith(PREFIX)) return null;
  try {
    return JSON.parse(window.name.slice(PREFIX.length)) as Identity;
  } catch {
    return null;
  }
}

function getter(target: object, key: string, get: () => unknown) {
  try {
    Object.defineProperty(target, key, { get, configurable: true, enumerable: true });
  } catch {
    // A page that froze the property first keeps it.
  }
}

/** Replaces a method the way the platform defines one: writable, configurable, not enumerable. */
function method(target: object, key: string, value: (...args: never[]) => unknown) {
  try {
    Object.defineProperty(target, key, { value, writable: true, configurable: true });
  } catch {
    // A page that froze the method first keeps it.
  }
}

/**
 * Takes the page offline or slows its requests, as `{__msimNetwork: conditions}` from the
 * simulator says (null for neither); `initial` comes with the identity so it holds from the
 * start. Offline, `navigator.onLine` is false, `fetch` and XHR fail as with no connection,
 * sockets close at once, and new images, styles, scripts and fonts are refused by a CSP the
 * page then keeps until it reloads. Slowed, `fetch` and XHR wait out the latency and the upload,
 * and a `fetch` body arrives at the download speed. What the page loads itself (images, styles,
 * scripts) isn't slowed: only the browser's own throttling can reach those.
 */
function networkThrottle(initial: NetworkConditions | null) {
  let net = initial;
  let blocked = false;

  const sleep = (ms: number, signal?: AbortSignal | null) =>
    new Promise<void>((resolve, reject) => {
      if (ms <= 0) return resolve();
      if (signal?.aborted) return reject(signal.reason);
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(signal.reason);
        },
        { once: true },
      );
    });
  const bodySize = (body: unknown): number => {
    if (typeof body === "string") return new TextEncoder().encode(body).byteLength;
    if (body instanceof Blob) return body.size;
    if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return body.byteLength;
    if (body instanceof URLSearchParams) return body.toString().length;
    return 0;
  };

  // Anything the page starts loading from now on that isn't already in memory is refused.
  const blockLoads = () => {
    if (blocked) return;
    const add = () => {
      if (blocked || !document.head) return false;
      blocked = true;
      const meta = document.createElement("meta");
      meta.httpEquiv = "Content-Security-Policy";
      meta.content = [
        "img-src data: blob:",
        "media-src data: blob:",
        "font-src data: blob:",
        "style-src 'unsafe-inline' data: blob:",
        "script-src 'unsafe-inline' 'unsafe-eval' data: blob:",
        "frame-src about: data: blob:",
      ].join("; ");
      document.head.prepend(meta);
      return true;
    };
    if (add()) return;
    const observer = new MutationObserver(() => {
      if (add()) observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  };

  getter(Navigator.prototype, "onLine", () => !net?.offline);

  const nativeFetch = window.fetch;
  window.fetch = async function fetch(input: RequestInfo | URL, init?: RequestInit) {
    const now = net;
    if (now?.offline) throw new TypeError("Failed to fetch");
    if (!now) return nativeFetch(input, init);
    const signal = init?.signal ?? (input instanceof Request ? input.signal : null);
    await sleep(now.latency + transferMs(bodySize(init?.body), now.upload), signal);
    const response = await nativeFetch(input, init);
    if (!now.download || !response.body || response.status < 200 || response.type === "opaque") {
      return response;
    }
    const reader = response.body.getReader();
    const slowed = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        await sleep(transferMs(value.byteLength, now.download));
        controller.enqueue(value);
      },
      cancel: (reason) => reader.cancel(reason),
    });
    const copy = new Response(slowed, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    for (const key of ["url", "redirected", "type"] as const) {
      Object.defineProperty(copy, key, { value: response[key] });
    }
    return copy;
  };

  const XHR = XMLHttpRequest.prototype;
  const nativeOpen = XHR.open;
  const nativeSend = XHR.send;
  const sync = new WeakSet<XMLHttpRequest>();
  method(XHR, "open", function (this: XMLHttpRequest, ...args: never[]) {
    delete (this as { readyState?: number }).readyState;
    const async = (args as unknown[])[2];
    if (async === false) sync.add(this);
    else sync.delete(this);
    return (nativeOpen as (...a: unknown[]) => void).apply(this, args);
  });
  method(XHR, "send", function (this: XMLHttpRequest, body?: never) {
    const now = net;
    if (!now || sync.has(this) || this.readyState !== XMLHttpRequest.OPENED) {
      return nativeSend.call(this, body);
    }
    if (now.offline) {
      setTimeout(() => {
        Object.defineProperty(this, "readyState", {
          value: XMLHttpRequest.DONE,
          configurable: true,
        });
        this.dispatchEvent(new Event("readystatechange"));
        this.dispatchEvent(new ProgressEvent("error"));
        this.dispatchEvent(new ProgressEvent("loadend"));
      });
      return;
    }
    setTimeout(
      () => {
        if (this.readyState === XMLHttpRequest.OPENED) nativeSend.call(this, body);
      },
      now.latency + transferMs(bodySize(body), now.upload),
    );
  });

  // Offline, a socket fails to connect, as one does with no network.
  for (const name of ["WebSocket", "EventSource"] as const) {
    const Native = window[name] as unknown as new (...args: unknown[]) => { close(): void };
    window[name] = new Proxy(Native, {
      construct(target, args, newTarget) {
        const socket = Reflect.construct(target, args, newTarget) as { close(): void };
        if (net?.offline) socket.close();
        return socket;
      },
    }) as never;
  }
  const nativeBeacon = Navigator.prototype.sendBeacon;
  method(Navigator.prototype, "sendBeacon", function (this: Navigator, ...args: never[]) {
    return net?.offline ? false : (nativeBeacon as (...a: unknown[]) => boolean).apply(this, args);
  });

  if (net?.offline) blockLoads();

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as { __msimNetwork?: unknown } | null;
    if (!data || !("__msimNetwork" in data)) return;
    const next = (data.__msimNetwork ?? null) as NetworkConditions | null;
    const was = !!net?.offline;
    net = next;
    if (!!next?.offline !== was) {
      if (next?.offline) blockLoads();
      window.dispatchEvent(new Event(next?.offline ? "offline" : "online"));
    }
  });
}

/**
 * Gives the page another language, time zone and location, from before any of its own scripts
 * run. The time zone reaches `Intl`, the `Date` local-time methods and strings, and dates made
 * from local fields or strings; a worker, or a frame the page makes, still sees the real one.
 */
function regionOverrides({ language, timeZone, geo }: RegionIdentity) {
  const locale = language || undefined;
  const zone = timeZone && isTimeZone(timeZone) ? timeZone : "";

  if (locale) {
    const list = Object.freeze(languageList(locale));
    getter(Navigator.prototype, "language", () => locale);
    getter(Navigator.prototype, "languages", () => list);
  }

  const withLocale = (given: unknown) => (given === undefined ? locale : given);
  const withZone = (options: unknown) =>
    zone && (options == null || (options as { timeZone?: unknown }).timeZone === undefined)
      ? { ...(options as object | undefined), timeZone: zone }
      : options;
  const intl = Intl as unknown as Record<string, new (...args: unknown[]) => unknown>;
  const wrap = (name: string, zoned: boolean) => {
    const Native = intl[name];
    if (!Native) return;
    const fix = ([given, options, ...rest]: unknown[]) => [
      withLocale(given),
      zoned ? withZone(options) : options,
      ...rest,
    ];
    intl[name] = new Proxy(Native, {
      construct: (target, args, newTarget) => Reflect.construct(target, fix(args), newTarget),
      apply: (target, self, args) => Reflect.apply(target as never, self, fix(args)),
    });
  };
  if (locale || zone) wrap("DateTimeFormat", true);
  if (locale) {
    for (const name of [
      "NumberFormat",
      "Collator",
      "PluralRules",
      "RelativeTimeFormat",
      "ListFormat",
      "Segmenter",
    ]) {
      wrap(name, false);
    }
  }

  const DateProto = Date.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]) {
    const native = DateProto[name]!;
    method(DateProto, name, function (this: Date, given?: never, options?: never) {
      return native.call(this, withLocale(given), withZone(options));
    });
  }
  if (locale) {
    for (const proto of [Number.prototype, BigInt.prototype] as unknown as Record<
      string,
      (...args: unknown[]) => unknown
    >[]) {
      const native = proto.toLocaleString as (...args: unknown[]) => unknown;
      method(proto, "toLocaleString", function (this: unknown, given?: never, options?: never) {
        return native.call(this, withLocale(given), options);
      });
    }
    const compare = String.prototype.localeCompare;
    method(String.prototype, "localeCompare", function (this: string, ...args: never[]) {
      const [that, given, options] = args as unknown[];
      return compare.call(this, that as string, withLocale(given) as string, options as never);
    });
  }

  if (zone) zonedDates(zone);
  if (geo.mode !== "off") fakeGeolocation(geo);
}

/** Makes `Date` work in `zone` wherever it would use the machine's local time. */
function zonedDates(zone: string) {
  const NativeDate = Date;
  const proto = NativeDate.prototype as unknown as Record<string, (...args: unknown[]) => unknown>;
  const getTime = NativeDate.prototype.getTime;
  const setTime = NativeDate.prototype.setTime;
  const nativeOffset = NativeDate.prototype.getTimezoneOffset;
  const wallOf = (t: number) => new NativeDate(t + zoneOffset(t, zone));

  for (const part of [
    "FullYear",
    "Month",
    "Date",
    "Day",
    "Hours",
    "Minutes",
    "Seconds",
    "Milliseconds",
  ]) {
    const utc = proto[`getUTC${part}`]!;
    method(proto, `get${part}`, function (this: Date) {
      const t = getTime.call(this);
      return Number.isNaN(t) ? NaN : utc.call(wallOf(t));
    });
  }
  for (const part of ["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds"]) {
    const utc = proto[`setUTC${part}`]!;
    method(proto, `set${part}`, function (this: Date, ...args: never[]) {
      const t = getTime.call(this);
      if (Number.isNaN(t) && part !== "FullYear") return NaN;
      const wall = Number.isNaN(t) ? new NativeDate(0) : wallOf(t);
      utc.apply(wall, args);
      return setTime.call(this, fromWallClock(getTime.call(wall), zone));
    });
  }
  method(proto, "getTimezoneOffset", function (this: Date) {
    const t = getTime.call(this);
    return Number.isNaN(t) ? NaN : -zoneOffset(t, zone) / 60_000;
  });
  method(proto, "toString", function (this: Date) {
    return fullString(getTime.call(this), zone);
  });
  method(proto, "toDateString", function (this: Date) {
    return dateString(getTime.call(this), zone);
  });
  method(proto, "toTimeString", function (this: Date) {
    return timeString(getTime.call(this), zone);
  });

  const nativeParse = NativeDate.parse;
  const parse = (text: string) => {
    const t = nativeParse(text);
    if (Number.isNaN(t) || !readsAsLocal(text)) return t;
    const wall = t - nativeOffset.call(new NativeDate(t)) * 60_000;
    return fromWallClock(wall, zone);
  };
  NativeDate.parse = parse;
  window.Date = new Proxy(NativeDate, {
    construct(target, args: unknown[], newTarget) {
      if (args.length >= 2) {
        const wall = (NativeDate.UTC as (...a: unknown[]) => number)(...args);
        return Reflect.construct(target, [fromWallClock(wall, zone)], newTarget);
      }
      if (args.length === 1 && typeof args[0] === "string") {
        return Reflect.construct(target, [parse(args[0])], newTarget);
      }
      return Reflect.construct(target, args, newTarget);
    },
    apply: () => fullString(NativeDate.now(), zone),
  });
}

/** Answers the page's location requests with `geo`: a place, a refusal, or no fix. */
function fakeGeolocation(geo: GeoSetting) {
  const define = (target: object, values: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(values)) {
      Object.defineProperty(target, key, { value, enumerable: true });
    }
    Object.defineProperty(target, "toJSON", { value: () => ({ ...values }) });
    return target;
  };
  const started = Date.now();
  const position = () => {
    const now = Date.now();
    const at = geo.moving
      ? routePoint(geo.latitude, geo.longitude, now - started)
      : { latitude: geo.latitude, longitude: geo.longitude, heading: null, speed: null };
    const coords = define(Object.create(GeolocationCoordinates.prototype), {
      latitude: at.latitude,
      longitude: at.longitude,
      accuracy: geo.accuracy,
      altitude: null,
      altitudeAccuracy: null,
      heading: at.heading,
      speed: at.speed,
    });
    const found = Object.create(GeolocationPosition.prototype) as object;
    Object.defineProperty(found, "coords", { value: coords, enumerable: true });
    Object.defineProperty(found, "timestamp", { value: now, enumerable: true });
    Object.defineProperty(found, "toJSON", {
      value: () => ({ coords: (coords as { toJSON(): unknown }).toJSON(), timestamp: now }),
    });
    return found as GeolocationPosition;
  };
  const failure = () => {
    const code = geo.mode === "denied" ? 1 : 2;
    return define(Object.create(GeolocationPositionError.prototype), {
      code,
      message: code === 1 ? "User denied Geolocation" : "Position unavailable",
    }) as GeolocationPositionError;
  };
  const answer = (onFix: PositionCallback, onError?: PositionErrorCallback | null) => {
    if (geo.mode === "here") onFix(position());
    else onError?.(failure());
  };

  const proto = Geolocation.prototype;
  const watches = new Map<number, ReturnType<typeof setInterval> | null>();
  let nextWatch = 1;
  method(proto, "getCurrentPosition", function (onFix: never, onError?: never) {
    setTimeout(() => answer(onFix, onError), 30);
  });
  method(proto, "watchPosition", function (onFix: never, onError?: never) {
    const id = nextWatch++;
    watches.set(id, null);
    setTimeout(() => {
      if (!watches.has(id)) return;
      answer(onFix, onError);
      if (geo.moving && geo.mode === "here") {
        watches.set(
          id,
          setInterval(() => answer(onFix, onError), 1000),
        );
      }
    }, 30);
    return id;
  });
  method(proto, "clearWatch", function (id: never) {
    const timer = watches.get(id);
    if (timer) clearInterval(timer);
    watches.delete(id);
  });

  const query = Permissions.prototype.query;
  method(Permissions.prototype, "query", async function (this: Permissions, descriptor: never) {
    const status = await query.call(this, descriptor);
    if ((descriptor as PermissionDescriptor | undefined)?.name === "geolocation") {
      const state = geo.mode === "denied" ? "denied" : "granted";
      Object.defineProperty(status, "state", { get: () => state, configurable: true });
    }
    return status;
  });
}

function spoofIdentity({ ua, platform, width, height, dpr }: Identity & { ua: string }) {
  const apple = platform === "ios" || platform === "ipad";
  const nav = Navigator.prototype;
  getter(nav, "userAgent", () => ua);
  getter(nav, "appVersion", () => ua.replace(/^Mozilla\//, ""));
  getter(nav, "platform", () =>
    platform === "ios" ? "iPhone" : platform === "ipad" ? "iPad" : "Linux armv81",
  );
  getter(nav, "vendor", () => (apple ? "Apple Computer, Inc." : "Google Inc."));
  getter(nav, "maxTouchPoints", () => 5);

  // Safari has no client hints at all.
  const chrome = /Chrome\/([\d.]+)/.exec(ua)?.[1] ?? "130.0.0.0";
  const major = chrome.split(".")[0];
  const brands = [
    { brand: "Chromium", version: major },
    { brand: "Google Chrome", version: major },
    { brand: "Not?A_Brand", version: "99" },
  ];
  const mobile = platform === "android";
  const uaData = {
    brands,
    mobile,
    platform: "Android",
    getHighEntropyValues: () =>
      Promise.resolve({
        brands,
        mobile,
        platform: "Android",
        architecture: "",
        bitness: "",
        model: /Android [\d.]+; ([^)]+)\)/.exec(ua)?.[1] ?? "",
        platformVersion: /Android ([\d.]+)/.exec(ua)?.[1] ?? "",
        uaFullVersion: chrome,
        fullVersionList: brands.map((b) => ({
          ...b,
          version: b.brand === "Not?A_Brand" ? "99.0.0.0" : chrome,
        })),
        wow64: false,
      }),
    toJSON: () => ({ brands, mobile, platform: "Android" }),
  };
  getter(nav, "userAgentData", () => (apple || !platform ? undefined : uaData));

  // The frame's own size says which way the device is turned.
  const portrait = () => window.innerWidth <= window.innerHeight;
  const screenWidth = () => (portrait() ? width : height);
  const screenHeight = () => (portrait() ? height : width);
  const screen = Screen.prototype;
  getter(screen, "width", screenWidth);
  getter(screen, "height", screenHeight);
  getter(screen, "availWidth", screenWidth);
  getter(screen, "availHeight", screenHeight);
  getter(window, "devicePixelRatio", () => dpr);
  getter(window, "orientation", () => (portrait() ? 0 : 90));

  // Phones have `ontouchstart` and friends on every element, and pages test for them.
  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    const key = `on${type}`;
    const handlers = new WeakMap<EventTarget, { handler: unknown; listener: EventListener }>();
    for (const owner of [window, Document.prototype, HTMLElement.prototype, SVGElement.prototype]) {
      if (key in owner) continue;
      Object.defineProperty(owner, key, {
        configurable: true,
        enumerable: true,
        get(this: EventTarget) {
          return handlers.get(this)?.handler ?? null;
        },
        set(this: EventTarget, handler: unknown) {
          const old = handlers.get(this);
          if (old) this.removeEventListener(type, old.listener);
          handlers.delete(this);
          if (typeof handler !== "function") return;
          const listener = (event: Event) => {
            if ((handler as (e: Event) => unknown).call(this, event) === false) {
              event.preventDefault();
            }
          };
          handlers.set(this, { handler, listener });
          this.addEventListener(type, listener);
        },
      });
    }
  }

  // `(grid: 0)` always matches a screen and `(grid: 1)` never does.
  const yes = "(grid: 0)";
  const no = "(grid: 1)";
  const rewrites: [RegExp, string][] = [
    [/\(\s*(any-)?pointer\s*:\s*coarse\s*\)/gi, yes],
    [/\(\s*(any-)?pointer\s*:\s*(fine|none)\s*\)/gi, no],
    [/\(\s*(any-)?hover\s*:\s*none\s*\)/gi, yes],
    [/\(\s*(any-)?hover\s*:\s*hover\s*\)/gi, no],
    [/\(\s*(any-)?pointer\s*\)/gi, yes],
    [/\(\s*(any-)?hover\s*\)/gi, no],
  ];
  const matchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query: string) =>
    matchMedia(rewrites.reduce((q, [pattern, value]) => q.replace(pattern, value), String(query)));
}

const FINGER = (fill: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32'><circle cx='16' cy='16' r='12' fill='${fill}' stroke='white' stroke-opacity='.9' stroke-width='2'/></svg>`,
  )}") 16 16, pointer`;

const TOUCH_CSS = `
html.__msim-touch, html.__msim-touch * { cursor: ${FINGER("rgba(24,24,27,.28)")} !important; }
html.__msim-touch.__msim-pressed, html.__msim-touch.__msim-pressed * { cursor: ${FINGER("rgba(24,24,27,.5)")} !important; }
html.__msim-touch img, html.__msim-touch a { -webkit-user-drag: none; }
html.__msim-dragging, html.__msim-dragging * { user-select: none !important; }
`;

/** Moving this far before letting go turns a press into a drag rather than a tap. */
const DRAG_START = 6;
/** Velocity is measured over this last stretch of the drag, in milliseconds. */
const SAMPLE_MS = 100;
/** A pause this long before letting go means no glide. */
const PAUSE_MS = 150;
/** Fraction of the glide speed kept per millisecond. */
const FRICTION = 0.997;
const MAX_SPEED = 6;
const STOP_SPEED = 0.02;

const EDITABLE =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [draggable="true"]';

type Press = {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastScreenX: number;
  lastScreenY: number;
  target: Element;
  scroller: Element | null;
  dragging: boolean;
  /** A vertical drag of the page itself, which can go past its top or bottom. */
  overscroll: boolean;
  samples: { t: number; x: number; y: number }[];
};

function root(): Element {
  return document.scrollingElement ?? document.documentElement;
}

function canScroll(element: Element, vertical: boolean): boolean {
  if (element === root()) {
    return vertical
      ? element.scrollHeight > window.innerHeight + 1
      : element.scrollWidth > window.innerWidth + 1;
  }
  const style = getComputedStyle(element);
  const overflow = vertical ? style.overflowY : style.overflowX;
  if (!/auto|scroll|overlay/.test(overflow)) return false;
  return vertical
    ? element.scrollHeight > element.clientHeight + 1
    : element.scrollWidth > element.clientWidth + 1;
}

/** Where a drag that started on `target` goes: null when the page handles that gesture itself. */
function scrollerFor(target: Element, vertical: boolean): Element | null {
  const pan = vertical ? "pan-y" : "pan-x";
  for (let node: Element | null = target; node; node = node.parentElement) {
    const action = getComputedStyle(node).touchAction;
    if (action !== "auto" && action !== "manipulation" && !action.includes(pan)) return null;
    if (node !== document.documentElement && node !== document.body && canScroll(node, vertical)) {
      return node;
    }
  }
  return canScroll(root(), vertical) ? root() : null;
}

/** True unless the page turned off the gesture with `touch-action` on the element or above. */
function touchAllows(target: Element, gesture: "pinch-zoom" | "double-tap"): boolean {
  for (let node: Element | null = target; node; node = node.parentElement) {
    const action = getComputedStyle(node).touchAction;
    if (action === "auto") continue;
    if (action === "manipulation") {
      if (gesture === "double-tap") return false;
      continue;
    }
    if (gesture === "double-tap" || !action.includes("pinch-zoom")) return false;
  }
  return true;
}

/** `overscroll-behavior-y` on the page: `contain` stops pull-to-refresh, `none` the effect too. */
function overscrollBehavior(): "auto" | "contain" | "none" {
  const values = [document.documentElement, document.body]
    .filter(Boolean)
    .map((el) => getComputedStyle(el).overscrollBehaviorY);
  if (values.includes("none")) return "none";
  return values.includes("contain") ? "contain" : "auto";
}

/** When touch mode last swallowed the click that ends a drag, so sync can skip it too. */
let swallowedAt = -Infinity;

const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;
const ZOOM_ANIMATION_MS = 260;

function touchMode(initial: boolean) {
  const html = document.documentElement;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(TOUCH_CSS);
  let on = false;
  let press: Press | null = null;
  /** The finger the mouse stands for while its button is down, as the page's touch events see it. */
  let finger: {
    id: number;
    target: Element;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    /** The page cancelled the touch, so it handles the gesture and gets no click. */
    byPage: boolean;
  } | null = null;
  /** How the last finger left the screen, for the mouse events a phone sends after it. */
  let lifted: { tap: boolean; byPage: boolean } | null = null;
  let glide = 0;
  /** Past the top (positive) or bottom (negative), in finger pixels, during a drag. */
  let over = 0;
  let lastTap: { t: number; x: number; y: number } | null = null;
  const post = (message: object) => window.parent.postMessage(message, "*");

  const setOn = (value: boolean) => {
    on = value;
    if (on && !document.adoptedStyleSheets.includes(sheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
    html.classList.toggle("__msim-touch", on);
    if (!on) {
      setZoom(NO_ZOOM);
      finger = null;
    }
  };

  // The visual viewport: the simulator scales and moves the frame to show it, and the page reads
  // it from `visualViewport`, while its layout stays as it is.
  let zoom: Zoom = NO_ZOOM;
  /** The simulator's own zoom of the device, so screen movement can be turned into page pixels. */
  let displayZoom = 1;
  let zoomAnimation = 0;
  const limits = () =>
    zoomLimits(document.querySelector('meta[name="viewport" i]')?.getAttribute("content") ?? null);
  const setZoom = (next: Zoom) => {
    const clamped = clampZoom(next, window.innerWidth, window.innerHeight, {
      min: 1,
      max: limits().max,
    });
    if (clamped.scale === zoom.scale && clamped.x === zoom.x && clamped.y === zoom.y) return;
    const resized = clamped.scale !== zoom.scale;
    zoom = clamped;
    post({ __msimZoom: zoom });
    const viewport = window.visualViewport;
    if (viewport) {
      if (resized) viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    }
  };
  const animateZoom = (to: Zoom) => {
    cancelAnimationFrame(zoomAnimation);
    const from = zoom;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ZOOM_ANIMATION_MS);
      const e = 1 - (1 - t) ** 3;
      setZoom({
        scale: from.scale + (to.scale - from.scale) * e,
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
      });
      if (t < 1) zoomAnimation = requestAnimationFrame(step);
    };
    zoomAnimation = requestAnimationFrame(step);
  };

  const viewport = window.visualViewport;
  if (viewport) {
    const proto = Object.getPrototypeOf(viewport) as object;
    const original = (key: string) => Object.getOwnPropertyDescriptor(proto, key)?.get;
    const width = original("width");
    const height = original("height");
    getter(proto, "scale", () => zoom.scale);
    getter(proto, "offsetLeft", () => zoom.x);
    getter(proto, "offsetTop", () => zoom.y);
    getter(proto, "pageLeft", () => window.scrollX + zoom.x);
    getter(proto, "pageTop", () => window.scrollY + zoom.y);
    getter(proto, "width", () => (width?.call(viewport) ?? window.innerWidth) / zoom.scale);
    getter(proto, "height", () => (height?.call(viewport) ?? window.innerHeight) / zoom.scale);
  }
  window.addEventListener("resize", () => setZoom(NO_ZOOM));

  /** A point on the screen, as fractions of its width and height, in the layout viewport. */
  const toPage = ([u, v]: [number, number]): [number, number] => [
    zoom.x + (u * window.innerWidth) / zoom.scale,
    zoom.y + (v * window.innerHeight) / zoom.scale,
  ];

  /**
   * Fires a touch event with these fingers; false when the page cancelled it. Once a drag is
   * scrolling, a phone no longer lets the page cancel its moves.
   */
  const touches = (
    type: string,
    target: Element,
    points: [number, number][],
    { cancelable = true, firstId = 9000 } = {},
  ) => {
    try {
      const list = points.map(
        ([x, y], i) =>
          new Touch({
            identifier: firstId + i,
            target,
            clientX: x,
            clientY: y,
            pageX: x + window.scrollX,
            pageY: y + window.scrollY,
            screenX: x,
            screenY: y,
            radiusX: 11,
            radiusY: 11,
            force: 1,
          }),
      );
      const ended = type === "touchend" || type === "touchcancel";
      return target.dispatchEvent(
        new TouchEvent(type, {
          touches: ended ? [] : list,
          targetTouches: ended ? [] : list,
          changedTouches: list,
          bubbles: true,
          cancelable: cancelable && type !== "touchcancel",
          composed: true,
        }),
      );
    } catch {
      return true;
    }
  };

  // Two fingers from the simulator: the page gets their touch events, and unless it handles
  // them itself the visual viewport zooms around the middle of the screen.
  let pinch: {
    start: Zoom;
    cx: number;
    cy: number;
    target: Element;
    points: [number, number][];
    byPage: boolean;
    zoomable: boolean;
  } | null = null;
  const onPinch = (phase: string, fractions: [number, number][], ratio: number) => {
    const points = fractions.map(toPage);
    if (phase === "start") {
      cancelAnimationFrame(zoomAnimation);
      stopGlide();
      const [cx, cy] = toPage([0.5, 0.5]);
      const target = document.elementFromPoint(cx, cy) ?? html;
      pinch = {
        start: zoom,
        cx,
        cy,
        target,
        points,
        byPage: !touches("touchstart", target, points),
        zoomable: limits().allowed && touchAllows(target, "pinch-zoom"),
      };
      return;
    }
    if (!pinch) return;
    if (phase === "end") {
      touches("touchend", pinch.target, pinch.points);
      pinch = null;
      return;
    }
    pinch.points = points;
    if (!touches("touchmove", pinch.target, points)) pinch.byPage = true;
    if (pinch.byPage || !pinch.zoomable) return;
    const scale = Math.min(limits().max, Math.max(1, pinch.start.scale * ratio));
    setZoom(zoomAround(pinch.start, scale, pinch.cx, pinch.cy));
  };

  const overscrollAllowed = () => overscrollBehavior() !== "none";
  const reportOver = (phase: "pull" | "release") => {
    post({ __msimOverscroll: { phase, amount: over, pull: overscrollBehavior() === "auto" } });
  };

  const stopGlide = () => {
    cancelAnimationFrame(glide);
    glide = 0;
  };

  const startGlide = (element: Element, vx: number, vy: number) => {
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      const { scrollLeft, scrollTop } = element;
      element.scrollBy({ left: -vx * dt, top: -vy * dt, behavior: "instant" });
      const moved = element.scrollLeft !== scrollLeft || element.scrollTop !== scrollTop;
      // A flick that runs into the top or bottom carries the page past it for a moment.
      if (!moved && element === root() && Math.abs(vy) > 0.3 && overscrollAllowed()) {
        post({ __msimOverscroll: { phase: "fling", amount: vy, pull: false } });
      }
      const decay = FRICTION ** dt;
      vx *= decay;
      vy *= decay;
      glide = moved && Math.hypot(vx, vy) > STOP_SPEED ? requestAnimationFrame(step) : 0;
    };
    glide = requestAnimationFrame(step);
  };

  const doubleTap = (x: number, y: number, target: Element) => {
    if (!limits().allowed || !touchAllows(target, "double-tap")) return;
    animateZoom(
      zoom.scale > 1.01
        ? NO_ZOOM
        : clampZoom(
            zoomAround(zoom, DOUBLE_TAP_ZOOM, x, y),
            window.innerWidth,
            window.innerHeight,
            {
              min: 1,
              max: limits().max,
            },
          ),
    );
  };

  const release = (glideOn: boolean) => {
    const done = press;
    press = null;
    html.classList.remove("__msim-pressed", "__msim-dragging");
    if (done?.overscroll && over !== 0) {
      reportOver("release");
      over = 0;
      glideOn = false;
    }
    if (!done?.dragging) return;

    // The click that follows a drag would otherwise follow whatever link the finger left on.
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    swallowedAt = performance.now();
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);

    const last = done.samples[done.samples.length - 1];
    // Holding still before letting go stops the page where it is, as on a phone.
    if (!glideOn || !done.scroller || zoom.scale > 1) return;
    if (performance.now() - last.t > PAUSE_MS) return;
    const recent = done.samples.filter((s) => last.t - s.t <= SAMPLE_MS);
    if (recent.length < 2) return;
    const first = recent[0];
    const dt = last.t - first.t;
    if (dt <= 0) return;
    const clamp = (v: number) => Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));
    startGlide(done.scroller, clamp((last.x - first.x) / dt), clamp((last.y - first.y) / dt));
  };

  const FINGER_ID = 1;
  const lift = (type: "touchend" | "touchcancel", x: number, y: number) => {
    const done = finger;
    finger = null;
    if (!done) return;
    const kept = touches(type, done.target, [[x, y]], { firstId: FINGER_ID });
    lifted = { tap: !done.moved && type === "touchend", byPage: done.byPage || !kept };
    setTimeout(() => (lifted = null), 0);
  };

  window.addEventListener("pointerdown", (event) => {
    stopGlide();
    cancelAnimationFrame(zoomAnimation);
    if (!on || event.button !== 0 || event.pointerType !== "mouse") return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    finger = {
      id: event.pointerId,
      target,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      byPage: false,
    };
    finger.byPage = !touches("touchstart", target, [[event.clientX, event.clientY]], {
      firstId: FINGER_ID,
    });
    if (finger.byPage || event.defaultPrevented || target.closest(EDITABLE)) return;
    html.classList.add("__msim-pressed");
    over = 0;
    press = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastScreenX: event.screenX,
      lastScreenY: event.screenY,
      target,
      scroller: null,
      dragging: false,
      overscroll: false,
      samples: [{ t: performance.now(), x: event.clientX, y: event.clientY }],
    };
  });

  // A phone sends no mouse events while the finger is down; after a tap it sends them all at
  // once, just before the click, and none at all when the page cancelled the touch.
  const replayMouse = (event: MouseEvent) => {
    const init = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      detail: 1,
    };
    for (const type of ["mousemove", "mousedown", "mouseup"]) {
      event.target?.dispatchEvent(
        new MouseEvent(type, { ...init, buttons: type === "mousedown" ? 1 : 0 }),
      );
    }
  };
  window.addEventListener(
    "mousedown",
    (event) => {
      if (!on || !event.isTrusted || event.button !== 0) return;
      event.stopImmediatePropagation();
      // A second click selects a word on a computer; a double tap zooms on a phone instead.
      if (event.detail > 1 && limits().allowed && !(event.target as Element)?.closest?.(EDITABLE)) {
        event.preventDefault();
      }
    },
    true,
  );
  window.addEventListener(
    "mousemove",
    (event) => {
      if (on && event.isTrusted && finger) event.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener(
    "mouseup",
    (event) => {
      if (!on || !event.isTrusted || event.button !== 0) return;
      event.stopImmediatePropagation();
      if (lifted?.tap && !lifted.byPage) replayMouse(event);
    },
    true,
  );
  window.addEventListener(
    "click",
    (event) => {
      if (!on || !event.isTrusted || !lifted?.byPage) return;
      swallowedAt = performance.now();
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  window.addEventListener(
    "pointermove",
    (event) => {
      if (finger && event.pointerId === finger.id) {
        if (event.buttons === 0) {
          lift("touchend", event.clientX, event.clientY);
        } else if (event.clientX !== finger.x || event.clientY !== finger.y) {
          finger.x = event.clientX;
          finger.y = event.clientY;
          if (Math.hypot(finger.x - finger.startX, finger.y - finger.startY) >= DRAG_START) {
            finger.moved = true;
          }
          const cancelable = !press?.dragging;
          const kept = touches("touchmove", finger.target, [[finger.x, finger.y]], {
            cancelable,
            firstId: FINGER_ID,
          });
          if (!kept && cancelable) {
            finger.byPage = true;
            press = null;
            html.classList.remove("__msim-pressed");
          }
        }
      }
      if (!press || event.pointerId !== press.id) return;
      if (event.buttons === 0) {
        release(false);
        return;
      }
      if (!press.dragging) {
        const dx = event.clientX - press.startX;
        const dy = event.clientY - press.startY;
        if (Math.hypot(dx, dy) < DRAG_START) return;
        const vertical = Math.abs(dy) >= Math.abs(dx);
        press.scroller = scrollerFor(press.target, vertical);
        // The page itself, even one too short to scroll, can be pulled past its edge.
        press.overscroll =
          vertical &&
          (press.scroller === null || press.scroller === root()) &&
          touchAllows(press.target, "pinch-zoom") &&
          overscrollAllowed();
        if (!press.scroller && !press.overscroll && zoom.scale <= 1) {
          press = null;
          html.classList.remove("__msim-pressed");
          return;
        }
        press.dragging = true;
        html.classList.add("__msim-dragging");
        window.getSelection()?.removeAllRanges();
      }

      // How far the finger moved, in page pixels. Zoomed in, the frame itself moves under the
      // pointer, so the screen position is the steady one to measure by.
      let fx = event.clientX - press.lastX;
      let fy = event.clientY - press.lastY;
      if (zoom.scale > 1) {
        const ratio = displayZoom * zoom.scale;
        fx = (event.screenX - press.lastScreenX) / ratio;
        fy = (event.screenY - press.lastScreenY) / ratio;
        const before = zoom;
        setZoom({ ...zoom, x: zoom.x - fx, y: zoom.y - fy });
        fx -= before.x - zoom.x;
        fy -= before.y - zoom.y;
      }

      if (press.overscroll && over !== 0) {
        const next = over + fy;
        if (Math.sign(next) === Math.sign(over)) {
          over = next;
          fy = 0;
        } else {
          over = 0;
          fy = next;
        }
      }
      const scroller = press.scroller;
      if (scroller) {
        const top = scroller.scrollTop;
        scroller.scrollBy({ left: -fx, top: -fy, behavior: "instant" });
        const leftover = fy - (top - scroller.scrollTop);
        if (press.overscroll && Math.abs(leftover) > 0.5) over += leftover;
      } else if (press.overscroll) {
        over += fy;
      }
      if (press.overscroll && (over !== 0 || fy !== 0)) reportOver("pull");

      press.lastX = event.clientX;
      press.lastY = event.clientY;
      press.lastScreenX = event.screenX;
      press.lastScreenY = event.screenY;
      const now = performance.now();
      press.samples.push({ t: now, x: event.clientX, y: event.clientY });
      while (press.samples.length > 2 && now - press.samples[0].t > SAMPLE_MS) {
        press.samples.shift();
      }
    },
    true,
  );

  window.addEventListener(
    "pointerup",
    (event) => {
      if (finger && event.pointerId === finger.id) lift("touchend", event.clientX, event.clientY);
      const tapped = press && !press.dragging && event.pointerId === press.id ? press : null;
      release(true);
      if (!tapped) return;
      const now = performance.now();
      if (
        lastTap &&
        now - lastTap.t < DOUBLE_TAP_MS &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < DOUBLE_TAP_SLOP
      ) {
        lastTap = null;
        doubleTap(event.clientX, event.clientY, tapped.target);
      } else {
        lastTap = { t: now, x: event.clientX, y: event.clientY };
      }
    },
    true,
  );
  window.addEventListener(
    "pointercancel",
    (event) => {
      if (finger && event.pointerId === finger.id) {
        lift("touchcancel", finger.x, finger.y);
      }
      release(false);
    },
    true,
  );

  // A trackpad pinch arrives as a wheel with Ctrl held, which would otherwise zoom the whole
  // simulator tab.
  window.addEventListener(
    "wheel",
    (event) => {
      stopGlide();
      if (!on || !event.ctrlKey) return;
      event.preventDefault();
      const target = event.target instanceof Element ? event.target : html;
      if (!limits().allowed || !touchAllows(target, "pinch-zoom")) return;
      cancelAnimationFrame(zoomAnimation);
      const scale = Math.min(limits().max, Math.max(1, zoom.scale * Math.exp(-event.deltaY / 100)));
      setZoom(zoomAround(zoom, scale, event.clientX, event.clientY));
    },
    { capture: true, passive: false },
  );
  window.addEventListener(
    "dragstart",
    (event) => {
      if (on && press) event.preventDefault();
    },
    true,
  );

  // Holding Alt (Option) shows the simulator's two pinch fingers over the screen.
  const alt = (down: boolean) => post({ __msimAlt: down });
  window.addEventListener("keydown", (event) => {
    if (on && event.key === "Alt" && !event.repeat) alt(true);
  });
  window.addEventListener("keyup", (event) => {
    if (on && event.key === "Alt") alt(false);
  });
  window.addEventListener("blur", () => alt(false));

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as {
      __msimTouch?: unknown;
      __msimDisplayZoom?: unknown;
      __msimPinch?: { phase?: unknown; points?: unknown; ratio?: unknown };
      __msimReload?: unknown;
      __msimPointerUp?: unknown;
    } | null;
    if (typeof data?.__msimTouch === "boolean") setOn(data.__msimTouch);
    else if (typeof data?.__msimDisplayZoom === "number" && data.__msimDisplayZoom > 0) {
      displayZoom = data.__msimDisplayZoom;
    } else if (data?.__msimPinch && on) {
      const { phase, points, ratio } = data.__msimPinch;
      const valid =
        Array.isArray(points) &&
        points.every(
          (p): p is [number, number] =>
            Array.isArray(p) && p.length === 2 && p.every((n) => Number.isFinite(n)),
        );
      if (typeof phase === "string" && valid && typeof ratio === "number" && ratio > 0) {
        onPinch(phase, points, ratio);
      }
    } else if (data?.__msimReload === true && on) {
      location.reload();
    } else if (data?.__msimPointerUp === true) {
      // The button was let go outside this frame, so no pointerup reached it.
      if (finger) lift("touchend", finger.x, finger.y);
      if (press) release(false);
    }
  });

  setOn(initial);
}

// Must match the keys in src/simulator/shortcuts.ts.
const SHORTCUT_KEYS = new Set([
  "r",
  "c",
  "d",
  "s",
  "v",
  "f",
  "+",
  "=",
  "-",
  "_",
  "0",
  "q",
  "i",
  "escape",
]);

/**
 * Hands the simulator's shortcut keys up while the page has focus. Only presses the page left
 * alone go up, so a site's own shortcut on the same key wins.
 */
function forwardShortcuts() {
  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!SHORTCUT_KEYS.has(event.key.toLowerCase())) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest("input, textarea, select"))
    ) {
      return;
    }
    window.parent.postMessage({ __msimKey: event.key }, "*");
  });
}

// Phones draw no scrollbar beside the page, only a brief overlay while it moves, so a page laid
// out here gets its full width as it would on the device.
const NO_SCROLLBARS_CSS = `
*, *::before, *::after { scrollbar-width: none !important; }
::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
`;

// For !important rules the first cascade layer wins over every later layer and over unlayered
// rules, so a site's own `scrollbar-width: thin !important` (a Tailwind utility, say, which
// sits in a layer) can't bring the scrollbar back. The style has to come first in <head> for
// its layer to be the first.
const LAYERED_CSS = `@layer __msim-scrollbars {${NO_SCROLLBARS_CSS}}`;
const STYLE_ID = "__msim-no-scrollbars";

/** Hides the scrollbars while `hidden`, and follows the simulator's messages after that. */
function hideScrollbars(initiallyHidden: boolean) {
  let hidden = initiallyHidden;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(NO_SCROLLBARS_CSS);
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = LAYERED_CSS;

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const value = (event.data as { __msimScrollbars?: unknown } | null)?.__msimScrollbars;
    if (typeof value !== "boolean") return;
    hidden = !value;
    if (hidden) {
      ensure();
    } else {
      style.remove();
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    }
  });

  // Sites that render the whole document, or set `adoptedStyleSheets` outright, can drop
  // either one.
  const ensure = () => {
    if (!hidden) return;
    const head = document.head;
    if (head && head.firstElementChild !== style) head.prepend(style);
    if (!document.adoptedStyleSheets.includes(sheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
  };
  ensure();

  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      ensure();
    });
  });
  observer.observe(document, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", ensure, { once: true });
  window.addEventListener("load", ensure, { once: true });
}

/**
 * While the simulator records, tells it that someone is using the page (at most every second),
 * so a recording left running with nothing happening can stop.
 */
function activityReporter() {
  const EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "input"] as const;
  let last = 0;
  const report = () => {
    const now = Date.now();
    if (now - last < 1000) return;
    last = now;
    window.parent.postMessage({ __msimActive: true }, "*");
  };
  let watching = false;
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const on = (event.data as { __msimWatch?: unknown } | null)?.__msimWatch;
    if (typeof on !== "boolean" || on === watching) return;
    watching = on;
    for (const type of EVENTS) {
      if (on) window.addEventListener(type, report, { capture: true, passive: true });
      else window.removeEventListener(type, report, { capture: true });
    }
  });
}

/**
 * While the simulator asks (`{__msimTargets: minimum}`, 0 to stop), outlines the buttons and
 * links smaller than the minimum in CSS pixels, and reports them up. Links inside running text
 * are reported apart, as WCAG 2.5.8 exempts them, and small targets less than 8px from another
 * are marked as crowded. `{__msimTargetShow: index}` scrolls to one of them and flashes it.
 */
function tapTargets() {
  const SELECTOR = [
    "a[href]",
    "button",
    "input:not([type='hidden'])",
    "select",
    "textarea",
    "summary",
    "label[for]",
    "[onclick]",
    "[tabindex]:not([tabindex='-1'])",
    ...["button", "link", "checkbox", "radio", "switch", "tab", "menuitem", "option"].map(
      (role) => `[role='${role}']`,
    ),
  ].join(",");
  const GAP = 8;
  const MAX_REPORTED = 50;
  type Found = { el: Element; rect: DOMRect; inline: boolean; crowded: boolean };

  let min = 0;
  let found: Found[] = [];
  let host: HTMLElement | null = null;
  let layer: ShadowRoot | null = null;
  let observer: MutationObserver | null = null;
  let frame = 0;
  let timer = 0;
  let lastReport = "";

  const inRunningText = (el: Element) => {
    if (el.tagName !== "A" || getComputedStyle(el).display !== "inline") return false;
    const own = (el.textContent ?? "").trim().length;
    const around = (el.parentElement?.textContent ?? "").trim().length;
    return around > own + 10;
  };
  const visible = (el: Element, rect: DOMRect) =>
    rect.width > 0 &&
    rect.height > 0 &&
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const labelOf = (el: Element) => {
    const name =
      el.getAttribute("aria-label") ||
      (el as HTMLInputElement).placeholder ||
      (el.textContent ?? "").trim().replace(/\s+/g, " ");
    const tag = el.tagName.toLowerCase();
    return name ? `${tag} "${name.slice(0, 40)}"` : tag;
  };
  const near = (a: DOMRect, b: DOMRect) =>
    Math.max(a.left - b.right, b.left - a.right, 0) ** 2 +
      Math.max(a.top - b.bottom, b.top - a.bottom, 0) ** 2 <
    GAP ** 2;

  const measure = () => {
    const all = [...document.querySelectorAll(SELECTOR)].filter((el) => el !== host);
    const rects = new Map(all.map((el) => [el, el.getBoundingClientRect()]));
    const small: Found[] = [];
    for (const el of all) {
      const rect = rects.get(el)!;
      if (rect.width >= min && rect.height >= min) continue;
      if (!visible(el, rect)) continue;
      // A small icon inside a big enough link or button is tapped through the bigger one.
      const outer = el.parentElement?.closest(SELECTOR);
      const outerRect = outer && rects.get(outer);
      if (outerRect && outerRect.width >= min && outerRect.height >= min) continue;
      small.push({ el, rect, inline: inRunningText(el), crowded: false });
    }
    for (const target of small) {
      if (target.inline) continue;
      target.crowded = all.some((other) => {
        if (other === target.el || other.contains(target.el) || target.el.contains(other)) {
          return false;
        }
        const rect = rects.get(other)!;
        return rect.width > 0 && near(target.rect, rect);
      });
    }
    found = small;
  };

  const draw = () => {
    if (!layer) return;
    const boxes = found.map(({ rect, inline, crowded }) => {
      const box = document.createElement("div");
      box.className = inline ? "inline" : crowded ? "small crowded" : "small";
      box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`;
      return box;
    });
    layer.replaceChildren(layer.querySelector("style")!, ...boxes);
  };

  const report = () => {
    const targets = found.filter((f) => !f.inline);
    const payload = {
      min,
      count: targets.length,
      crowded: targets.filter((f) => f.crowded).length,
      inline: found.length - targets.length,
      items: found.slice(0, MAX_REPORTED).map(({ el, rect, inline, crowded }) => ({
        label: labelOf(el),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        inline,
        crowded,
      })),
    };
    const text = JSON.stringify(payload);
    if (text === lastReport) return;
    lastReport = text;
    window.parent.postMessage({ __msimTargets: payload }, "*");
  };

  const run = () => {
    frame = 0;
    if (!min) return;
    measure();
    draw();
    report();
  };
  const soon = () => {
    if (min && !frame) frame = requestAnimationFrame(run);
  };
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(soon, 250);
  };

  const start = () => {
    if (!host) {
      host = document.createElement("msim-tap-targets");
      host.style.cssText =
        "position:fixed!important;inset:0!important;pointer-events:none!important;" +
        "z-index:2147483646!important;display:block!important;contain:strict!important";
      layer = host.attachShadow({ mode: "closed" });
      const style = document.createElement("style");
      style.textContent =
        "div{position:fixed;box-sizing:border-box;border-radius:3px}" +
        ".small{outline:2px solid #ef4444;background:rgb(239 68 68/.14)}" +
        ".crowded{background:repeating-linear-gradient(45deg,rgb(239 68 68/.35) 0 3px,transparent 3px 6px)}" +
        ".inline{outline:1.5px dashed #f59e0b}" +
        "@keyframes flash{50%{outline-width:6px;outline-color:#2563eb}}" +
        ".flash{animation:flash .4s ease 3}";
      layer.append(style);
    }
    if (!host.isConnected) document.documentElement.append(host);
    if (!observer) {
      observer = new MutationObserver((records) => {
        if (records.every((r) => r.target === host)) return;
        later();
      });
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
      window.addEventListener("scroll", soon, { capture: true, passive: true });
      window.addEventListener("resize", soon);
    }
    lastReport = "";
    soon();
  };

  const stop = () => {
    observer?.disconnect();
    observer = null;
    window.removeEventListener("scroll", soon, { capture: true });
    window.removeEventListener("resize", soon);
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = 0;
    host?.remove();
    found = [];
    lastReport = "";
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as { __msimTargets?: unknown; __msimTargetShow?: unknown } | null;
    if (typeof data?.__msimTargets === "number") {
      min = Math.max(0, data.__msimTargets);
      if (min) {
        if (document.documentElement) start();
      } else stop();
    } else if (typeof data?.__msimTargetShow === "number") {
      const target = found[data.__msimTargetShow];
      if (!target) return;
      target.el.scrollIntoView({ block: "center", inline: "nearest" });
      requestAnimationFrame(() => {
        run();
        const index = found.findIndex((f) => f.el === target.el);
        const box = layer?.querySelectorAll("div")[index];
        box?.classList.add("flash");
      });
    }
  });
}

/**
 * Tells the simulator whether the page asks to draw edge to edge (`viewport-fit=cover`), and
 * while it hands down insets (`{__msimSafeArea: {top, right, bottom, left}}`, or null), makes
 * `env(safe-area-inset-*)` give them. A desktop browser always resolves those to 0, so each
 * `env()` the page's styles use is pointed at a variable instead: in the sheets it can read,
 * `style` attributes, and rules the page's scripts add later. Sheets from another origin are
 * fetched again with CORS, and are left alone when that is refused.
 */
function safeAreas() {
  const SIDES = ["top", "right", "bottom", "left"] as const;
  const ENV = /env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,(?:[^()]|\([^()]*\))*)?\)/g;
  const MARK = "safe-area-inset-";
  const rewrite = (css: string) => css.replace(ENV, "var(--msim-safe-$1)");
  const vars = new CSSStyleSheet();
  const fetched = new Set<string>();
  // How many rules each sheet had when last gone through, so a pass only reads changed ones.
  const seen = new WeakMap<CSSStyleSheet, number>();
  let insets: Record<(typeof SIDES)[number], number> | null = null;
  let rewriting = false;
  let lastCover: boolean | null = null;
  let timer = 0;

  const cover = () =>
    /viewport-fit\s*=\s*cover/i.test(
      document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "",
    );
  const reportCover = (force = false) => {
    const now = cover();
    if (!force && now === lastCover) return;
    lastCover = now;
    window.parent.postMessage({ __msimCover: now }, "*");
  };

  const fixRules = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSImportRule) {
        if (rule.styleSheet) fixSheet(rule.styleSheet);
        continue;
      }
      const style = (rule as CSSStyleRule).style as CSSStyleDeclaration | undefined;
      if (style?.cssText.includes(MARK)) style.cssText = rewrite(style.cssText);
      const inner = (rule as CSSGroupingRule).cssRules as CSSRuleList | undefined;
      if (inner) fixRules(inner);
    }
  };
  const fixSheet = (sheet: CSSStyleSheet) => {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      copyCrossOrigin(sheet);
      return;
    }
    if (seen.get(sheet) === rules.length) return;
    seen.set(sheet, rules.length);
    fixRules(rules);
  };
  // Only the rules that use the insets are copied, into a `<style>` just after the original,
  // so they still come after the rest of that sheet.
  const copyCrossOrigin = (sheet: CSSStyleSheet) => {
    const href = sheet.href;
    const owner = sheet.ownerNode as Element | null;
    if (!href || !owner || fetched.has(href)) return;
    fetched.add(href);
    void fetch(href, { mode: "cors", credentials: "omit" })
      .then((response) => (response.ok ? response.text() : ""))
      .then((text) => {
        if (!text.includes(MARK)) return;
        const copy = new CSSStyleSheet({ baseURL: href });
        copy.replaceSync(rewrite(text));
        const used = [...copy.cssRules].map((r) => r.cssText).filter((t) => t.includes("--msim-"));
        const style = document.createElement("style");
        style.dataset.msimSafeArea = href;
        style.textContent = used.join("\n");
        owner.after(style);
      })
      .catch(() => {});
  };

  const fixAll = () => {
    if (!insets) return;
    rewriting = true;
    for (const sheet of document.styleSheets) fixSheet(sheet);
    for (const sheet of document.adoptedStyleSheets) if (sheet !== vars) fixSheet(sheet);
    for (const el of document.querySelectorAll<HTMLElement>(`[style*="${MARK}"]`)) {
      el.style.cssText = rewrite(el.style.cssText);
    }
    if (!document.adoptedStyleSheets.includes(vars)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, vars];
    }
    // The observer sees this pass's own changes after it ends, so they are let through then.
    queueMicrotask(() => (rewriting = false));
  };
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(fixAll, 50);
  };

  // Rules a page's scripts add through the CSSOM never show up as DOM changes.
  const proto = CSSStyleSheet.prototype;
  const insertRule = proto.insertRule;
  proto.insertRule = function (this: CSSStyleSheet, rule: string, index?: number) {
    return insertRule.call(this, insets ? rewrite(rule) : rule, index);
  };
  const replaceSync = proto.replaceSync;
  proto.replaceSync = function (this: CSSStyleSheet, text: string) {
    replaceSync.call(this, insets && this !== vars ? rewrite(text) : text);
  };
  const replace = proto.replace;
  proto.replace = function (this: CSSStyleSheet, text: string) {
    return replace.call(this, insets ? rewrite(text) : text);
  };

  new MutationObserver((records) => {
    if (records.some((r) => r.target.nodeName === "META" || r.addedNodes.length)) reportCover();
    if (insets && !rewriting) later();
  }).observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["style", "content", "href", "media"],
  });
  // A linked sheet has no rules to read until it has loaded.
  document.addEventListener(
    "load",
    (event) => {
      if (insets && (event.target as Element | null)?.nodeName === "LINK") later();
    },
    true,
  );
  document.addEventListener("DOMContentLoaded", () => reportCover());

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as { __msimSafeArea?: unknown } | null;
    if (!data || !("__msimSafeArea" in data)) return;
    const given = data.__msimSafeArea as Record<string, unknown> | null;
    insets =
      given && SIDES.every((side) => typeof given[side] === "number")
        ? (given as Record<(typeof SIDES)[number], number>)
        : null;
    const value = (side: string) =>
      insets ? `${insets[side as keyof typeof insets]}px` : `env(safe-area-inset-${side})`;
    vars.replaceSync(`:root{${SIDES.map((s) => `--msim-safe-${s}:${value(s)};`).join("")}}`);
    fixAll();
    reportCover(true);
  });
}

/**
 * While the simulator records with a drawn cursor: hides the real one, which a tab capture
 * leaves out anyway, and tells the simulator where the pointer is so it can draw it.
 */
function recordingCursor() {
  const CLASS = "__msim-rec";
  const style = document.createElement("style");
  // Stronger than the touch mode's fingertip, which also sets the cursor with !important.
  style.textContent = `:root.${CLASS}.${CLASS}, :root.${CLASS}.${CLASS} * { cursor: none !important; }`;
  let at: { x: number; y: number } | null = null;
  let frame = 0;

  const post = (down: boolean) => {
    if (at) window.parent.postMessage({ __msimPointer: { ...at, down } }, "*");
  };
  const onMove = (event: PointerEvent) => {
    at = { x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      post(false);
    });
  };
  const onDown = (event: PointerEvent) => {
    at = { x: event.clientX, y: event.clientY };
    post(true);
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const on = (event.data as { __msimCursor?: unknown } | null)?.__msimCursor;
    if (typeof on !== "boolean") return;
    document.documentElement.classList.toggle(CLASS, on);
    if (on) {
      (document.head ?? document.documentElement).append(style);
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerdown", onDown, true);
    } else {
      style.remove();
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerdown", onDown, true);
    }
  });
}

/**
 * Tells the simulator whether the page is a web app that opens like an installed one: a
 * manifest whose `display` (or first `display_override`) is standalone or fullscreen.
 */
function pwaReporter() {
  const report = (pwa: boolean) => window.parent.postMessage({ __msimPwa: pwa }, "*");
  const check = async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel~="manifest"]');
    if (!link?.href) return report(false);
    try {
      const response = await fetch(link.href, {
        credentials: link.crossOrigin === "use-credentials" ? "include" : "same-origin",
      });
      const manifest = (await response.json()) as {
        display?: unknown;
        display_override?: unknown;
      };
      const override = Array.isArray(manifest.display_override)
        ? manifest.display_override[0]
        : undefined;
      const display = typeof override === "string" ? override : manifest.display;
      report(display === "standalone" || display === "fullscreen");
    } catch {
      report(false);
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void check(), { once: true });
  } else {
    void check();
  }
}

/**
 * Reports the page's scroll position to the simulator, as a ratio and as the section at the
 * top, and applies the one it's sent back, which keeps several devices on the same spot. The
 * simulator ignores the reports while sync is off.
 */
function scrollBridge() {
  let suppressOnce = false;
  let frame: number | null = null;
  window.addEventListener(
    "scroll",
    () => {
      if (suppressOnce) {
        suppressOnce = false;
        return;
      }
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        window.parent.postMessage({ __simScroll: true, ...scrollReport() }, "*");
      });
    },
    { passive: true },
  );

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as {
      __simScrollApply?: unknown;
      ratio?: unknown;
      section?: unknown;
    } | null;
    if (data?.__simScrollApply !== true || typeof data.ratio !== "number") return;
    const top = scrollTopFor(data.ratio, data.section);
    suppressOnce = Math.abs(top - window.scrollY) > 0.5;
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  });
}

/**
 * Reports the colour the top of the page shows, its `theme-color` or else the first solid
 * background under the top edge, so the status bar can take it on as Safari and Chrome do.
 */
function topColorReporter() {
  const probe = document.createElement("i");
  const toRgb = (value: string): string | null => {
    probe.style.color = "";
    probe.style.color = value;
    if (!probe.style.color) return null;
    document.documentElement.appendChild(probe);
    const rgb = getComputedStyle(probe).color;
    probe.remove();
    return rgb;
  };
  const solid = (color: string) =>
    color !== "transparent" && !/,\s*0(\.0+)?\)$/.test(color) && !/\/\s*0\)$/.test(color);

  let last: string | null = null;
  const read = () => {
    let color: string | null = null;
    const meta = Array.from(
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    ).find((m) => !m.media || window.matchMedia(m.media).matches);
    if (meta?.content) color = toRgb(meta.content);
    for (
      let node = color ? null : document.elementFromPoint(window.innerWidth / 2, 1);
      node;
      node = node.parentElement
    ) {
      const background = getComputedStyle(node).backgroundColor;
      if (solid(background)) {
        color = background;
        break;
      }
    }
    const report = color ?? "";
    if (report === last) return;
    last = report;
    window.parent.postMessage({ __simTopColor: true, color: report }, "*");
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(read, 120);
  };
  const start = () => {
    read();
    window.addEventListener("scroll", later, { passive: true });
    new MutationObserver(later).observe(document.head, {
      childList: true,
      subtree: true,
      attributes: true,
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
}

// Mirrors FieldInfo in src/simulator/keyboard/layout.ts.
type FieldInfo = {
  kind: "text" | "email" | "url" | "search" | "number" | "decimal";
  enter: string;
  multiline: boolean;
  suggest: boolean;
};

const TEXT_TYPES = /^(text|email|url|search|tel|number|password)$/;

function isField(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLInputElement)
    return TEXT_TYPES.test(el.type) && !el.readOnly && !el.disabled;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  return el.isContentEditable;
}

function fieldInfo(el: HTMLElement): FieldInfo {
  const mode = (el.getAttribute("inputmode") ?? "").toLowerCase();
  const type = el instanceof HTMLInputElement ? el.type : "text";
  const oneTimeCode = el.getAttribute("autocomplete") === "one-time-code";
  let kind: FieldInfo["kind"] = "text";
  if (mode === "decimal") kind = "decimal";
  else if (
    mode === "numeric" ||
    mode === "tel" ||
    type === "tel" ||
    type === "number" ||
    oneTimeCode
  ) {
    kind = "number";
  } else if (mode === "email" || type === "email") kind = "email";
  else if (mode === "url" || type === "url") kind = "url";
  else if (mode === "search" || type === "search") kind = "search";
  const off = (name: string) => (el.getAttribute(name) ?? "").toLowerCase() === "off";
  return {
    kind,
    enter: (el.getAttribute("enterkeyhint") ?? "").toLowerCase(),
    multiline: el instanceof HTMLTextAreaElement || el.isContentEditable,
    // As on a phone, no word suggestions where they'd be wrong or would show what's typed.
    suggest:
      type !== "password" &&
      kind !== "email" &&
      kind !== "number" &&
      kind !== "decimal" &&
      !off("autocomplete") &&
      !off("autocorrect"),
  };
}

/** Up to 60 characters before the caret in a field, for the keyboard's word suggestions. */
function textBeforeCaret(el: HTMLElement): string {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const end = el.selectionStart ?? el.value.length;
    return el.value.slice(Math.max(0, end - 60), end);
  }
  const selection = window.getSelection();
  if (!selection?.anchorNode || !el.contains(selection.anchorNode)) return "";
  const range = document.createRange();
  range.selectNodeContents(el);
  range.setEnd(selection.anchorNode, selection.anchorOffset);
  return range.toString().slice(-60);
}

/**
 * Tells the simulator when a text field takes or loses focus, so it can bring the on-screen
 * keyboard up or down, and types the keys pressed on that keyboard into the field.
 */
function keyboardBridge() {
  let field: HTMLElement | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  const post = (message: object) => window.parent.postMessage({ __msimKb: true, ...message }, "*");

  window.addEventListener(
    "focusin",
    (event) => {
      const target = event.target as Element | null;
      if (!isField(target)) return;
      clearTimeout(closeTimer);
      field = target;
      post({ action: "open", info: fieldInfo(target) });
      reportText();
    },
    true,
  );

  let reported: string | null = null;
  const reportText = () => {
    if (!field || !fieldInfo(field).suggest) return;
    const before = textBeforeCaret(field);
    if (before === reported) return;
    reported = before;
    post({ action: "text", before });
  };
  window.addEventListener("input", () => queueMicrotask(reportText), true);
  document.addEventListener("selectionchange", reportText);
  window.addEventListener(
    "focusout",
    () => {
      clearTimeout(closeTimer);
      // Focus may be moving on to another field.
      closeTimer = setTimeout(() => {
        if (isField(document.activeElement) && document.hasFocus()) return;
        field = null;
        reported = null;
        post({ action: "close" });
      }, 150);
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (field) post({ action: "press", key: event.key });
    },
    true,
  );

  // The page just got shorter: bring the field above the keyboard, as a phone does.
  const hidden = (el: Element) => {
    const rect = el.getBoundingClientRect();
    return rect.bottom > window.innerHeight - 8 || rect.top < 0;
  };
  const reveal = () => {
    if (field && hidden(field)) field.scrollIntoView({ block: "center", behavior: "instant" });
  };

  const fields = () =>
    Array.from(document.querySelectorAll("input, textarea, [contenteditable]")).filter(
      (el): el is HTMLElement => isField(el) && el.getClientRects().length > 0,
    );

  const type = (key: string) => {
    if (!field) return;
    if (document.activeElement !== field) field.focus({ preventScroll: true });
    clearTimeout(closeTimer);
    if (key === "Backspace") {
      document.execCommand("delete");
      return;
    }
    if (key !== "Enter") {
      document.execCommand("insertText", false, key);
      return;
    }
    const { enter, multiline } = fieldInfo(field);
    if (multiline && !enter) {
      document.execCommand("insertText", false, "\n");
      return;
    }
    if (enter === "next") {
      const list = fields();
      const next = list[list.indexOf(field) + 1];
      if (next) next.focus();
      else field.blur();
      return;
    }
    if (enter === "done") {
      field.blur();
      return;
    }
    const init = {
      key: "Enter",
      code: "Enter",
      keyCode: 13,
      which: 13,
      bubbles: true,
      cancelable: true,
    };
    const go = field.dispatchEvent(new KeyboardEvent("keydown", init));
    field.dispatchEvent(new KeyboardEvent("keyup", init));
    const form = (field as HTMLInputElement).form;
    if (go && form) form.requestSubmit();
  };

  // A suggestion takes the place of the word being typed, followed by a space.
  const putWord = (word: string) => {
    if (!field) return;
    if (document.activeElement !== field) field.focus({ preventScroll: true });
    const typed = /[A-Za-z']+$/.exec(textBeforeCaret(field))?.[0].length ?? 0;
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      const end = field.selectionStart ?? field.value.length;
      field.setSelectionRange(end - typed, end);
    } else {
      const selection = window.getSelection();
      for (let i = 0; i < typed; i++) selection?.modify("extend", "backward", "character");
    }
    document.execCommand("insertText", false, `${word} `);
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as {
      __msimKbKey?: unknown;
      __msimKbShown?: unknown;
      __msimKbWord?: unknown;
    } | null;
    if (typeof data?.__msimKbKey === "string") type(data.__msimKbKey);
    else if (typeof data?.__msimKbWord === "string") putWord(data.__msimKbWord);
    else if (data?.__msimKbShown === true) setTimeout(reveal, 30);
  });
}

// Mirrors SyncTarget in src/simulator/interaction-sync.ts.
type SyncTarget = { selectors: string[]; tag: string; text: string; link: boolean };

const CLICKABLE =
  'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [onclick], [tabindex]';

function cssPath(el: Element): string {
  const parts: string[] = [];
  for (let node: Element | null = el; node && node !== document.documentElement;) {
    const parent: Element | null = node.parentElement;
    const tag = node.tagName.toLowerCase();
    if (!parent) {
      parts.unshift(tag);
      break;
    }
    const same = Array.from(parent.children).filter((c) => c.tagName === node!.tagName);
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(node) + 1})` : tag);
    node = parent;
  }
  return parts.join(" > ");
}

/** Ways to find the same element in another device's copy of the page, surest first. */
function describe(el: Element): SyncTarget {
  const selectors: string[] = [];
  const attr = (name: string) => {
    const value = el.getAttribute(name);
    if (value) selectors.push(`${el.tagName.toLowerCase()}[${name}="${CSS.escape(value)}"]`);
  };
  for (const name of ["data-testid", "data-test", "data-cy"]) attr(name);
  if (el.id && !/\d{4,}|:r/.test(el.id)) selectors.push(`#${CSS.escape(el.id)}`);
  for (const name of ["name", "aria-label", "placeholder", "href", "for"]) attr(name);
  selectors.push(cssPath(el));
  const anchor = el instanceof HTMLAnchorElement ? el : null;
  const href = anchor?.getAttribute("href") ?? null;
  return {
    selectors,
    tag: el.tagName.toLowerCase(),
    text: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80),
    link:
      !!href && !href.startsWith("#") && !/^javascript:/i.test(href) && anchor?.target !== "_blank",
  };
}

function findTarget({ selectors, tag, text }: SyncTarget): HTMLElement | null {
  for (const selector of selectors) {
    try {
      const found = document.querySelectorAll<HTMLElement>(selector);
      if (found.length === 1) return found[0];
      // A selector several elements share still decides it when the text picks one out.
      const byText = Array.from(found).find((f) => (f.textContent ?? "").trim() === text);
      if (byText) return byText;
    } catch {
      // A selector this page's CSS engine refuses.
    }
  }
  if (!text) return null;
  return (
    Array.from(document.getElementsByTagName(tag)).find(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && (el.textContent ?? "").trim().replace(/\s+/g, " ") === text,
    ) ?? null
  );
}

function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
) {
  const proto = Object.getPrototypeOf(el) as object;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

// Mirrors INSPECT_STYLES in src/simulator/inspector.ts.
const INSPECT_STYLES = [
  "display",
  "position",
  "width",
  "height",
  "margin",
  "padding",
  "border",
  "border-radius",
  "box-sizing",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "color",
  "background-color",
  "text-align",
  "flex-direction",
  "flex-wrap",
  "justify-content",
  "align-items",
  "gap",
  "grid-template-columns",
  "overflow",
  "opacity",
  "z-index",
];

function inspectInfo(el: Element) {
  const style = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return {
    target: describe(el),
    label: inspectLabel(el),
    width: Math.round(rect.width * 100) / 100,
    height: Math.round(rect.height * 100) / 100,
    styles: Object.fromEntries(INSPECT_STYLES.map((name) => [name, style.getPropertyValue(name)])),
  };
}

function inspectLabel(el: Element): string {
  const id = el.id ? `#${el.id}` : "";
  const classes = Array.from(el.classList)
    .slice(0, 3)
    .map((c) => `.${c}`)
    .join("");
  return `${el.tagName.toLowerCase()}${id}${classes}`;
}

const INSPECT_COLORS = {
  margin: "rgba(246, 178, 107, 0.66)",
  border: "rgba(255, 229, 153, 0.66)",
  padding: "rgba(147, 196, 125, 0.55)",
  content: "rgba(111, 168, 220, 0.66)",
};

/**
 * Inspect mode: the element under the pointer is outlined with its margin, border and padding,
 * as DevTools draws them, and clicking pins it instead of reaching the page. The simulator then
 * asks the other devices to outline the same element and report its styles.
 */
function inspector() {
  const post = (message: object) => window.parent.postMessage(message, "*");
  let on = false;
  let hovered: Element | null = null;
  let pinned: Element | null = null;
  let frame = 0;

  const host = document.createElement("msim-inspector");
  host.style.cssText =
    "all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;";
  const shadow = host.attachShadow({ mode: "open" });
  const layer = (color: string) => {
    const div = document.createElement("div");
    div.style.cssText = `position: fixed; background: ${color}; box-sizing: border-box;`;
    shadow.append(div);
    return div;
  };
  const boxes = {
    margin: layer(INSPECT_COLORS.margin),
    border: layer(INSPECT_COLORS.border),
    padding: layer(INSPECT_COLORS.padding),
    content: layer(INSPECT_COLORS.content),
  };
  const label = document.createElement("div");
  label.setAttribute("data-inspect-label", "");
  label.style.cssText =
    "position: fixed; max-width: calc(100vw - 8px); padding: 3px 6px; border-radius: 4px; background: #18181b; color: #fafafa; font: 500 11px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 2px 8px rgba(0,0,0,.25);";
  shadow.append(label);

  const place = (div: HTMLElement, x: number, y: number, w: number, h: number) => {
    div.style.left = `${x}px`;
    div.style.top = `${y}px`;
    div.style.width = `${Math.max(0, w)}px`;
    div.style.height = `${Math.max(0, h)}px`;
  };

  const draw = () => {
    frame = 0;
    const el = (on && hovered) || pinned;
    if (!el || !el.isConnected) {
      host.remove();
      return;
    }
    if (!host.isConnected) document.documentElement.append(host);
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const n = (v: string) => parseFloat(v) || 0;
    const m = [n(s.marginTop), n(s.marginRight), n(s.marginBottom), n(s.marginLeft)];
    const b = [
      n(s.borderTopWidth),
      n(s.borderRightWidth),
      n(s.borderBottomWidth),
      n(s.borderLeftWidth),
    ];
    const p = [n(s.paddingTop), n(s.paddingRight), n(s.paddingBottom), n(s.paddingLeft)];
    place(boxes.margin, r.left - m[3], r.top - m[0], r.width + m[1] + m[3], r.height + m[0] + m[2]);
    place(boxes.border, r.left, r.top, r.width, r.height);
    place(
      boxes.padding,
      r.left + b[3],
      r.top + b[0],
      r.width - b[1] - b[3],
      r.height - b[0] - b[2],
    );
    place(
      boxes.content,
      r.left + b[3] + p[3],
      r.top + b[0] + p[0],
      r.width - b[1] - b[3] - p[1] - p[3],
      r.height - b[0] - b[2] - p[0] - p[2],
    );
    const size = `${Math.round(r.width * 10) / 10} × ${Math.round(r.height * 10) / 10}`;
    const font = `${s.fontSize} ${s.fontFamily.split(",")[0]!.replace(/["']/g, "")}`;
    label.textContent = `${inspectLabel(el)}  ${size}  ${font}  ${s.color}`;
    const below = r.bottom + m[2] + 4;
    label.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - 200))}px`;
    label.style.top =
      below + 22 < window.innerHeight ? `${below}px` : `${Math.max(4, r.top - m[0] - 26)}px`;
    // Kept in place as the page scrolls or moves under it.
    frame = requestAnimationFrame(draw);
  };
  const redraw = () => {
    cancelAnimationFrame(frame);
    draw();
  };

  const targetOf = (event: Event): Element | null => {
    const first = event.composedPath()[0];
    return first instanceof Element && first !== host ? first : null;
  };

  // While inspecting, presses and clicks stop here and never reach the page.
  const block = (event: Event) => {
    if (!on || !event.isTrusted) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of [
    "pointerdown",
    "pointerup",
    "mousedown",
    "mouseup",
    "dblclick",
    "contextmenu",
    "auxclick",
  ]) {
    window.addEventListener(type, block, { capture: true, passive: false });
  }
  window.addEventListener(
    "click",
    (event) => {
      if (!on || !event.isTrusted) return;
      block(event);
      const el = targetOf(event);
      if (!el) return;
      pinned = el;
      redraw();
      post({ __msimInspected: inspectInfo(el) });
    },
    true,
  );
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!on) return;
      const el = targetOf(event);
      if (el === hovered) return;
      hovered = el;
      redraw();
    },
    true,
  );
  document.addEventListener("pointerleave", () => {
    hovered = null;
    if (on) redraw();
  });
  window.addEventListener(
    "keydown",
    (event) => {
      if (on && event.key === "Escape") post({ __msimInspectExit: true });
    },
    true,
  );

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as {
      __msimInspect?: unknown;
      __msimInspectPin?: SyncTarget | null;
      __msimInspectClear?: unknown;
    } | null;
    if (typeof data?.__msimInspect === "boolean") {
      on = data.__msimInspect;
      hovered = null;
      document.documentElement.style.cursor = on ? "crosshair" : "";
      redraw();
    } else if (data?.__msimInspectClear) {
      pinned = null;
      redraw();
    } else if (data && "__msimInspectPin" in data && data.__msimInspectPin) {
      const el = findTarget(data.__msimInspectPin);
      pinned = el;
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
      redraw();
      post({ __msimInspectReport: el ? inspectInfo(el) : null });
    }
  });
}

/** Without the device tag the simulator adds, which a page's own navigation drops anyway. */
function untagged(href: string): string {
  try {
    const url = new URL(href);
    url.searchParams.delete("__sim_device");
    return url.href;
  } catch {
    return href;
  }
}

/**
 * Reports clicks, typing and page changes the person makes, and repeats the ones another device
 * reports. Events the bridge itself fires are not trusted, which keeps them from echoing back.
 */
function interactionSync() {
  const post = (message: object) => window.parent.postMessage(message, "*");

  window.addEventListener(
    "click",
    (event) => {
      if (!event.isTrusted || performance.now() - swallowedAt < 80) return;
      const origin = event.target instanceof Element ? event.target : null;
      const el = origin?.closest(CLICKABLE) ?? origin;
      if (!el || el instanceof HTMLSelectElement) return;
      // Typing fields sync their value instead; a click on them only moves the caret.
      if (
        el.matches(
          'input:not([type="checkbox"], [type="radio"], [type="submit"], [type="button"]), textarea',
        )
      )
        return;
      post({ __msimAct: { kind: "click", target: describe(el) } });
    },
    true,
  );

  const onValue = (event: Event) => {
    if (!event.isTrusted) return;
    const el = event.target;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      if (event.type !== "change") return;
      post({ __msimAct: { kind: "check", target: describe(el), checked: el.checked } });
    } else if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    ) {
      if (el instanceof HTMLSelectElement ? event.type !== "change" : event.type !== "input")
        return;
      post({ __msimAct: { kind: "value", target: describe(el), value: el.value } });
    }
  };
  window.addEventListener("input", onValue, true);
  window.addEventListener("change", onValue, true);

  // `soft` is a change the page made itself without loading a new document.
  let reported = "";
  const reportUrl = (soft: boolean) => {
    const href = untagged(location.href);
    if (href === reported) return;
    reported = href;
    post({ __msimNav: { url: href, soft } });
  };
  const softChange = () => reportUrl(true);
  for (const method of ["pushState", "replaceState"] as const) {
    const original = history[method].bind(history);
    history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      queueMicrotask(softChange);
    };
  }
  window.addEventListener("popstate", softChange);
  window.addEventListener("hashchange", softChange);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => reportUrl(false), { once: true });
  } else {
    reportUrl(false);
  }

  type Act = { kind: string; target: SyncTarget; value?: string; checked?: boolean };
  type Nav = { url: string; full: string; soft: boolean };

  const applyAct = (act: Act, el: HTMLElement) => {
    if (act.kind === "click") {
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
        el.dispatchEvent(
          new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
          }),
        );
      }
      el.click();
    } else if (act.kind === "check" && el instanceof HTMLInputElement) {
      if (el.checked !== act.checked) el.click();
    } else if (
      act.kind === "value" &&
      (el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement)
    ) {
      setNativeValue(el, act.value ?? "");
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };

  const applyNav = (nav: Nav) => {
    if (untagged(location.href) === nav.url) return;
    reported = nav.url;
    const target = new URL(nav.url);
    const sameDocument =
      target.origin === location.origin &&
      target.pathname === location.pathname &&
      target.search === new URL(untagged(location.href)).search;
    // A router's change on the same site: let the router take the new address the way the
    // back button does. Anything else loads the page afresh, with the device tag the
    // User-Agent rule looks for; only a hash change stays in the same document.
    if (sameDocument) {
      location.hash = target.hash;
    } else if (nav.soft && target.origin === location.origin) {
      history.pushState(null, "", nav.url);
      window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    } else {
      location.href = nav.full;
    }
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as {
      __msimActApply?: Act;
      __msimNavApply?: Nav;
      __msimReplay?: { id: number; step: (Act & { kind: string }) | ({ kind: "navigate" } & Nav) };
    } | null;
    const act = data?.__msimActApply;
    if (act) {
      const el = findTarget(act.target);
      if (!el) {
        post({ __msimActMissed: act.target.text || act.target.selectors.at(-1) });
        return;
      }
      applyAct(act, el);
      return;
    }
    // A replayed step. Its element may not be there yet, so the simulator asks again until it
    // is; the answer goes before the step, which may unload the page.
    const replay = data?.__msimReplay;
    if (replay && typeof replay.id === "number" && replay.step) {
      const { id, step } = replay;
      if (step.kind === "navigate") {
        post({ __msimReplayAck: { id, ok: true } });
        applyNav(step as Nav);
        return;
      }
      const el = findTarget((step as Act).target);
      post({ __msimReplayAck: { id, ok: !!el } });
      if (el) applyAct(step as Act, el);
      return;
    }
    const nav = data?.__msimNavApply;
    if (nav && typeof nav.url === "string") applyNav(nav);
  });

  // An AI agent's click, typing, scroll or inspect, by CSS selector. The answer goes before
  // the action, as a click may unload the page.
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const call = (
      event.data as {
        __msimAgent?: {
          id?: unknown;
          op?: unknown;
          selector?: unknown;
          text?: unknown;
          to?: unknown;
        };
      } | null
    )?.__msimAgent;
    if (!call || typeof call.id !== "number") return;
    const answer = (result: { ok: true; value?: unknown } | { ok: false; error: string }) =>
      post({ __msimAgentResult: { id: call.id, ...result } });
    if (call.op === "scroll" && typeof call.to === "number") {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      answer({ ok: true });
      window.scrollTo({ top: Math.max(0, max) * call.to, behavior: "instant" });
      return;
    }
    const selector = typeof call.selector === "string" ? call.selector : call.to;
    if (typeof selector !== "string") return answer({ ok: false, error: "No selector." });
    let el: Element | null;
    try {
      el = document.querySelector(selector);
    } catch {
      return answer({ ok: false, error: `“${selector}” isn't a CSS selector.` });
    }
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) {
      return answer({ ok: false, error: `Nothing matches “${selector}”.` });
    }
    switch (call.op) {
      case "inspect":
        return answer({ ok: true, value: inspectInfo(el) });
      case "scroll":
        answer({ ok: true });
        el.scrollIntoView({ block: "start", behavior: "instant" });
        return;
      case "click":
        el.scrollIntoView({ block: "nearest", behavior: "instant" });
        answer({ ok: true });
        applyAct({ kind: "click", target: describe(el) }, el as HTMLElement);
        return;
      case "type":
        if (!(
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement ||
          el instanceof HTMLSelectElement
        )) {
          return answer({ ok: false, error: `“${selector}” isn't a field that takes text.` });
        }
        applyAct({ kind: "value", target: describe(el), value: String(call.text ?? "") }, el);
        return answer({ ok: true, value: el.value });
    }
    answer({ ok: false, error: "Unknown action." });
  });
}

// Mirrors LogEntry and RequestEntry in src/simulator/devtools.ts, less the device.
type PageLog = { level: string; text: string; at: number };
type PageRequest = {
  method: string;
  url: string;
  status: number;
  type: string;
  ms: number;
  size: number;
  at: number;
  failed: boolean;
};

function formatArg(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`;
  if (value instanceof Element) {
    return `<${value.tagName.toLowerCase()}${value.id ? `#${value.id}` : ""}>`;
  }
  try {
    const json = JSON.stringify(value, (_key, v: unknown) =>
      typeof v === "bigint" ? `${v}n` : typeof v === "function" ? "ƒ" : v,
    );
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
}

/**
 * Passes the page's console output, uncaught errors and network requests up to the simulator's
 * console panel, a few times a second rather than one message each.
 */
function devtoolsBridge() {
  const logs: PageLog[] = [];
  const requests: PageRequest[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    if (logs.length === 0 && requests.length === 0) return;
    // A page logging in a tight loop only sends its latest lines.
    window.parent.postMessage(
      { __msimDev: { logs: logs.slice(-200), requests: requests.slice(-200) } },
      "*",
    );
    logs.length = 0;
    requests.length = 0;
  };
  const queue = () => {
    timer ??= setTimeout(flush, 250);
  };

  const log = (level: string, args: unknown[]) => {
    const text = args.map(formatArg).join(" ");
    logs.push({
      level,
      text: text.length > 4000 ? `${text.slice(0, 4000)}…` : text,
      at: Date.now(),
    });
    queue();
  };
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      log(level, args);
    };
  }
  window.addEventListener("error", (event) => {
    if (event.error || event.message) log("error", [event.error ?? event.message]);
  });
  window.addEventListener("unhandledrejection", (event) => {
    log("error", ["Uncaught (in promise)", event.reason]);
  });

  const request = (entry: Omit<PageRequest, "at">) => {
    requests.push({ ...entry, at: Date.now() });
    queue();
  };

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = performance.now();
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const url = input instanceof Request ? input.url : String(input);
    try {
      const response = await originalFetch(input, init);
      const size = Number(response.headers.get("content-length") ?? 0);
      request({
        method,
        url: response.url || url,
        status: response.status,
        type: "fetch",
        ms: performance.now() - started,
        size,
        failed: !response.ok,
      });
      return response;
    } catch (error) {
      request({
        method,
        url,
        status: 0,
        type: "fetch",
        ms: performance.now() - started,
        size: 0,
        failed: true,
      });
      throw error;
    }
  };

  const open = XMLHttpRequest.prototype.open;
  const send = XMLHttpRequest.prototype.send;
  const xhrInfo = new WeakMap<XMLHttpRequest, { method: string; url: string }>();
  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    xhrInfo.set(this, { method: method.toUpperCase(), url: String(url) });
    return (open as (...args: unknown[]) => void).call(this, method, url, ...rest);
  } as typeof open;
  XMLHttpRequest.prototype.send = function (
    this: XMLHttpRequest,
    body?: Document | XMLHttpRequestBodyInit | null,
  ) {
    const started = performance.now();
    this.addEventListener("loadend", () => {
      const info = xhrInfo.get(this);
      if (!info) return;
      request({
        method: info.method,
        url: this.responseURL || new URL(info.url, location.href).href,
        status: this.status,
        type: "xhr",
        ms: performance.now() - started,
        size: Number(this.getResponseHeader("content-length") ?? 0),
        failed: this.status === 0 || this.status >= 400,
      });
    });
    return send.call(this, body);
  };

  // Everything else the page loads: scripts, styles, images, fonts. Fetches are logged above
  // with their method.
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
        if (entry.initiatorType === "fetch" || entry.initiatorType === "xmlhttprequest") continue;
        const status = entry.responseStatus ?? 0;
        request({
          method: "GET",
          url: entry.name,
          status,
          type: entry.initiatorType,
          ms: entry.duration,
          size: entry.transferSize || entry.encodedBodySize,
          failed: status >= 400,
        });
      }
    }).observe({ type: "resource", buffered: true });
  } catch {
    // No resource timing here.
  }
}

/**
 * Steps the page through a full-page screenshot for the simulator, which captures the tab at each
 * step and stitches the pieces. Fixed and sticky bars are hidden where they'd repeat: the top ones
 * after the first step, the bottom ones before the last.
 */
function fullPageBridge() {
  let scroller: Element | null = null;
  let startTop = 0;
  let bars: { el: HTMLElement; top: boolean; visibility: string }[] = [];

  const pickScroller = (): Element => {
    if (canScroll(root(), true)) return root();
    let best: Element | null = null;
    let area = 0;
    for (const el of document.querySelectorAll("body *")) {
      if (!canScroll(el, true)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width * rect.height > area) {
        best = el;
        area = rect.width * rect.height;
      }
    }
    return best ?? root();
  };

  const findBars = () => {
    const found: typeof bars = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const position = getComputedStyle(el).position;
      if (position !== "fixed" && position !== "sticky") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      found.push({
        el,
        top: rect.top + rect.height / 2 < window.innerHeight / 2,
        visibility: el.style.visibility,
      });
    }
    return found;
  };

  const showBars = (top: boolean, bottom: boolean) => {
    for (const bar of bars) {
      const show = bar.top ? top : bottom;
      bar.el.style.visibility = show ? bar.visibility : "hidden";
    }
  };

  const report = (id: unknown, el: Element) => {
    const isRoot = el === root();
    const rect = isRoot ? null : el.getBoundingClientRect();
    window.parent.postMessage(
      {
        __msimFullAt: {
          id,
          scroll: isRoot ? window.scrollY : el.scrollTop,
          top: rect ? Math.max(0, rect.top) : 0,
          height: rect ? Math.min(rect.height, window.innerHeight) : window.innerHeight,
          total: el.scrollHeight,
          viewport: window.innerHeight,
        },
      },
      "*",
    );
  };

  const scrollTo = (el: Element, top: number) => {
    if (el === root()) window.scrollTo({ top, behavior: "instant" });
    else el.scrollTo({ top, behavior: "instant" });
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent) return;
    const data = event.data as {
      __msimFull?: unknown;
      id?: unknown;
      y?: unknown;
      first?: unknown;
      last?: unknown;
    } | null;
    const step = data?.__msimFull;
    if (step === "start") {
      scroller = pickScroller();
      startTop = scroller === root() ? window.scrollY : scroller.scrollTop;
      bars = findBars();
      scrollTo(scroller, 0);
    } else if (step === "scroll" && scroller && typeof data?.y === "number") {
      scrollTo(scroller, data.y);
      showBars(data.first === true, data.last === true);
    } else if (step === "end" && scroller) {
      showBars(true, true);
      scrollTo(scroller, startTop);
      scroller = null;
      bars = [];
      return;
    } else {
      return;
    }
    const el = scroller;
    requestAnimationFrame(() => requestAnimationFrame(() => report(data?.id, el)));
  });
}

const identity = readIdentity();
if (identity) {
  networkThrottle(identity.network ?? null);
  if (identity.region) regionOverrides(identity.region);
  devtoolsBridge();
  fullPageBridge();
  if (identity.ua && identity.platform) spoofIdentity({ ...identity, ua: identity.ua });
  hideScrollbars(!identity.scrollbars);
  touchMode(identity.touch);
  pwaReporter();
  recordingCursor();
  activityReporter();
  tapTargets();
  safeAreas();
  forwardShortcuts();
  scrollBridge();
  topColorReporter();
  keyboardBridge();
  // Before the interaction sync, so a click that pins an element isn't passed on.
  inspector();
  interactionSync();
}

// Keeps the names above out of the global scope while type-checking. The build wraps the file
// in a function, which drops this line.
export {};
