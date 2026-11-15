import { expect, test } from "vitest";

import { hasFrameArt, phoneTopCut, topCutClasses } from "./bezel-style";

const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; SM-S921B) Chrome/120.0.0.0 Mobile";

test("devices with real frame art are told apart from the basic frame", () => {
  expect(hasFrameArt("iphone-17-pro")).toBe(true);
  expect(hasFrameArt("galaxy-s24")).toBe(false);
  expect(hasFrameArt("iphone-15-pro")).toBe(false);
});

test("each phone family gets its own top cut-out", () => {
  expect(phoneTopCut({ id: "galaxy-s24", ua: ANDROID_UA })).toBe("punch");
  expect(phoneTopCut({ id: "iphone-14", ua: null })).toBe("notch");
  expect(phoneTopCut({ id: "iphone-se", ua: null })).toBe("none");
  expect(phoneTopCut({ id: "iphone-15-pro", ua: null })).toBe("island");
});

test("a turned phone puts its cut-out on the left edge", () => {
  expect(topCutClasses("punch", true)).toContain("left-2.5");
  expect(topCutClasses("punch", false)).toContain("top-2.5");
  expect(topCutClasses("none", false)).toBeNull();
});
