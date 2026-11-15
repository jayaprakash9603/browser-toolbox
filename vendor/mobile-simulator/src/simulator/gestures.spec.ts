import { describe, expect, it } from "vitest";

import {
  MAX_ZOOM,
  clampZoom,
  flingOvershoot,
  overscrollEffect,
  pinchScale,
  rubberBand,
  stretchScale,
  zoomAround,
  zoomLimits,
} from "./gestures";

describe("zoomLimits", () => {
  it("lets an ordinary page zoom up to five times", () => {
    expect(zoomLimits("width=device-width, initial-scale=1")).toEqual({
      min: 1,
      max: MAX_ZOOM,
      allowed: true,
    });
    expect(zoomLimits(null).allowed).toBe(true);
  });

  it("follows maximum-scale", () => {
    expect(zoomLimits("width=device-width, maximum-scale=3").max).toBe(3);
    expect(zoomLimits("maximum-scale=10").max).toBe(MAX_ZOOM);
  });

  it("refuses with user-scalable=no or a maximum-scale of 1", () => {
    expect(zoomLimits("width=device-width, user-scalable=no")).toEqual({
      min: 1,
      max: 1,
      allowed: false,
    });
    expect(zoomLimits("user-scalable=0").allowed).toBe(false);
    expect(zoomLimits("initial-scale=1; maximum-scale=1").allowed).toBe(false);
  });
});

describe("clampZoom", () => {
  it("keeps the scale in its limits and the view on the page", () => {
    expect(clampZoom({ scale: 9, x: 500, y: -5 }, 400, 800, { min: 1, max: 5 })).toEqual({
      scale: 5,
      x: 320,
      y: 0,
    });
    expect(clampZoom({ scale: 0.5, x: 20, y: 20 }, 400, 800, { min: 1, max: 5 })).toEqual({
      scale: 1,
      x: 0,
      y: 0,
    });
  });
});

describe("zoomAround", () => {
  it("keeps the pinched point where it is on the screen", () => {
    const next = zoomAround({ scale: 1, x: 0, y: 0 }, 2, 200, 400);
    expect(next).toEqual({ scale: 2, x: 100, y: 200 });
    // On screen, (page - offset) * scale is the same before and after.
    expect((200 - next.x) * next.scale).toBe(200);
  });
});

describe("rubberBand", () => {
  it("follows less the further it goes, and never past the dimension", () => {
    const near = rubberBand(50, 800);
    const far = rubberBand(500, 800);
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(50);
    expect(far / 500).toBeLessThan(near / 50);
    expect(rubberBand(1e9, 800)).toBeLessThan(800);
    expect(rubberBand(-50, 800)).toBe(-near);
    expect(rubberBand(50, 0)).toBe(0);
  });
});

describe("stretchScale", () => {
  it("grows a little with the pull, whichever way", () => {
    expect(stretchScale(0, 800)).toBe(1);
    expect(stretchScale(200, 800)).toBeGreaterThan(1);
    expect(stretchScale(-200, 800)).toBe(stretchScale(200, 800));
    expect(stretchScale(1e9, 800)).toBeLessThan(1.5);
  });
});

describe("flingOvershoot and pinchScale", () => {
  it("carries a fast flick further, up to a limit", () => {
    expect(flingOvershoot(1)).toBe(40);
    expect(flingOvershoot(-10)).toBe(-120);
  });

  it("scales with the distance between the fingers", () => {
    expect(pinchScale(1, 100, 250)).toBe(2.5);
    expect(pinchScale(2, 0, 50)).toBe(2);
  });
});

describe("overscrollEffect", () => {
  it("bounces on Apple devices and stretches on Android, unless set", () => {
    expect(overscrollEffect("auto", "ios")).toBe("bounce");
    expect(overscrollEffect("auto", "ipad")).toBe("bounce");
    expect(overscrollEffect("auto", "android")).toBe("stretch");
    expect(overscrollEffect("auto", null)).toBe("none");
    expect(overscrollEffect("none", "ios")).toBe("none");
    expect(overscrollEffect("stretch", "ios")).toBe("stretch");
  });
});
