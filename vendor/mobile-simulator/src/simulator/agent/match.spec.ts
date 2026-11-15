import { describe, expect, it } from "vitest";

import { PRESET_DEVICES } from "@/shared/devices";
import { panesFor } from "../environments";
import { isTimeZone, pickDevices, pickPanes } from "./match";

const phone = PRESET_DEVICES.find((d) => d.id === "iphone-17-pro")!;
const tablet = PRESET_DEVICES.find((d) => d.id === "ipad-mini")!;

describe("pickPanes", () => {
  const panes = panesFor([phone, tablet], []);

  it("takes every device when none is named, and one by id or name in any case", () => {
    expect(pickPanes(panes, undefined)).toHaveLength(2);
    expect(pickPanes(panes, "iphone-17-pro").map((p) => p.key)).toEqual(["iphone-17-pro"]);
    expect(pickPanes(panes, "ipad mini").map((p) => p.key)).toEqual(["ipad-mini"]);
  });

  it("says which devices are shown when the name matches none", () => {
    expect(() => pickPanes(panes, "Pixel 8")).toThrow(/Shown: iPhone 17 Pro, iPad Mini/);
    expect(() => pickPanes([], undefined)).toThrow(/No device is shown/);
  });
});

describe("pickDevices", () => {
  it("finds devices in order, once each, and lists the unknown ones", () => {
    expect(pickDevices(PRESET_DEVICES, ["iPad Mini", "iphone-17-pro", "ipad-mini"])).toEqual([
      tablet,
      phone,
    ]);
    expect(() => pickDevices(PRESET_DEVICES, ["Nokia 3310"])).toThrow(
      /Unknown devices: Nokia 3310/,
    );
  });
});

describe("isTimeZone", () => {
  it("knows real zones", () => {
    expect(isTimeZone("Europe/Paris")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
  });
});
