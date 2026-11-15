import { describe, expect, it } from "vitest";

import { markHeight, watermarkSpots } from "./watermark";

const picture = { width: 1000, height: 800 };
const mark = { width: 100, height: 40 };

describe("watermarkSpots", () => {
  it("keeps a corner mark the same margin from both edges", () => {
    const [spot] = watermarkSpots(picture, mark, "bottom-right");
    expect(spot!.x + mark.width).toBeCloseTo(1000 - 28);
    expect(spot!.y + mark.height).toBeCloseTo(800 - 28);
    const [corner] = watermarkSpots(picture, mark, "top-left");
    expect(corner!.x).toBeCloseTo(28);
    expect(corner!.y).toBeCloseTo(28);
  });

  it("centres a middle mark", () => {
    expect(watermarkSpots(picture, mark, "center")).toEqual([{ x: 450, y: 380 }]);
  });

  it("tiles the whole picture, shifting every other row", () => {
    const spots = watermarkSpots(picture, mark, "tiled");
    const rows = [...new Set(spots.map((s) => s.y))];
    expect(rows.length).toBeGreaterThan(4);
    const firstRow = spots.filter((s) => s.y === rows[0]).map((s) => s.x);
    const secondRow = spots.filter((s) => s.y === rows[1]).map((s) => s.x);
    expect(secondRow[0]).toBeLessThan(firstRow[0]!);
    // Every part of the picture has a mark near it, across and down.
    expect(Math.max(...spots.map((s) => s.x))).toBeGreaterThan(1000 - 220);
    expect(Math.max(...spots.map((s) => s.y))).toBeGreaterThan(800 - 140);
    expect(spots.every((s) => s.x < 1000 && s.y < 800 && s.x + mark.width > 0)).toBe(true);
  });
});

describe("markHeight", () => {
  it("is a share of the shorter side", () => {
    expect(markHeight(picture, 10)).toBe(80);
    expect(markHeight({ width: 300, height: 2000 }, 10)).toBe(30);
  });
});
