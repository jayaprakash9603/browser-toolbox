import { describe, expect, it } from "vitest";

import { networkConditions, networkLabel, transferMs } from "./network";

const CUSTOM = { latency: 500, download: 2500, upload: 100 };

describe("networkConditions", () => {
  it("reads a preset, fills in custom, and leaves the rest unthrottled", () => {
    expect(networkConditions("slow-3g", CUSTOM)).toEqual({
      offline: false,
      latency: 2000,
      download: 400,
      upload: 400,
    });
    expect(networkConditions("offline", CUSTOM)?.offline).toBe(true);
    expect(networkConditions("custom", CUSTOM)).toEqual({ offline: false, ...CUSTOM });
    expect(networkConditions("none", CUSTOM)).toBeNull();
    expect(networkConditions(undefined, CUSTOM)).toBeNull();
    expect(networkConditions("warp-speed", CUSTOM)).toBeNull();
  });
});

describe("networkLabel", () => {
  it("names a preset, and spells out custom speeds", () => {
    expect(networkLabel("3g", networkConditions("3g", CUSTOM))).toBe("3G");
    expect(networkLabel("custom", networkConditions("custom", CUSTOM))).toBe("2.5 Mb/s · 500 ms");
    expect(networkLabel("none", null)).toBeNull();
  });
});

describe("transferMs", () => {
  it("takes a second to move 50 KB at 400 kb/s, and no time unlimited", () => {
    expect(transferMs(50_000, 400)).toBe(1000);
    expect(transferMs(50_000, 0)).toBe(0);
  });
});
