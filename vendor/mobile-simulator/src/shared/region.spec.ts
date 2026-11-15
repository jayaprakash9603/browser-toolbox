import { describe, expect, it } from "vitest";

import {
  PLACES,
  ROUTE_RADIUS,
  ROUTE_SPEED,
  acceptLanguage,
  isDefaultRegion,
  languageList,
  routePoint,
} from "./region";
import { isTimeZone } from "./zone-time";

describe("languageList", () => {
  it("follows a regional tag with its bare language", () => {
    expect(languageList("ja-JP")).toEqual(["ja-JP", "ja"]);
    expect(languageList("fr")).toEqual(["fr"]);
  });
});

describe("acceptLanguage", () => {
  it("weights the bare language below the regional one", () => {
    expect(acceptLanguage("pt-BR")).toBe("pt-BR,pt;q=0.9");
    expect(acceptLanguage("de")).toBe("de");
  });
});

describe("PLACES", () => {
  it("only names real time zones and sensible coordinates", () => {
    for (const place of PLACES) {
      expect(isTimeZone(place.timeZone), place.id).toBe(true);
      expect(Math.abs(place.latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(place.longitude)).toBeLessThanOrEqual(180);
    }
  });
});

describe("isDefaultRegion", () => {
  it("is only true with nothing changed", () => {
    const geo = { mode: "off" as const, latitude: 0, longitude: 0, accuracy: 20, moving: false };
    expect(isDefaultRegion({ language: "", timeZone: "", geo })).toBe(true);
    expect(isDefaultRegion({ language: "", timeZone: "Asia/Tokyo", geo })).toBe(false);
    expect(isDefaultRegion({ language: "", timeZone: "", geo: { ...geo, mode: "denied" } })).toBe(
      false,
    );
  });
});

describe("routePoint", () => {
  it("starts at the coordinates heading east, at a steady speed", () => {
    expect(routePoint(51.5, -0.12, 0)).toEqual({
      latitude: 51.5,
      longitude: -0.12,
      heading: 90,
      speed: ROUTE_SPEED,
    });
  });

  it("goes round the loop and comes back", () => {
    const lap = ((2 * Math.PI * ROUTE_RADIUS) / ROUTE_SPEED) * 1000;
    const half = routePoint(0, 0, lap / 2);
    expect(half.latitude * 111_320).toBeCloseTo(2 * ROUTE_RADIUS, 3);
    expect(half.longitude).toBeCloseTo(0, 9);
    expect(half.heading).toBeCloseTo(270, 6);
    const back = routePoint(0, 0, lap);
    expect(back.latitude).toBeCloseTo(0, 9);
    expect(back.longitude).toBeCloseTo(0, 9);
  });

  it("covers the same ground east-west at any latitude", () => {
    const quarter = ((Math.PI / 2) * ROUTE_RADIUS * 1000) / ROUTE_SPEED;
    const east = routePoint(60, 10, quarter).longitude - 10;
    expect(east * 111_320 * Math.cos(Math.PI / 3)).toBeCloseTo(ROUTE_RADIUS, 3);
  });
});
