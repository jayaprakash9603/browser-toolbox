import { describe, expect, it } from "vitest";

import { findSection, pickAnchor, scrollForAnchor, type PlacedSection } from "./section-anchor";

const key = (id: string, tag = "h2", text = "", index = 0) => ({ id, tag, text, index });
const placed = (k: ReturnType<typeof key>, top: number): PlacedSection => ({ key: k, top });

describe("pickAnchor", () => {
  it("takes the section that starts nearest above the top, and how far through it we are", () => {
    const sections = [
      placed(key("intro"), -900),
      placed(key("pricing"), -100),
      placed(key("faq"), 300),
    ];
    expect(pickAnchor(sections, 2000)).toEqual({ key: key("pricing"), progress: 0.25 });
  });

  it("measures the last section to the end of the page", () => {
    expect(pickAnchor([placed(key("faq"), -200)], 600)).toEqual({
      key: key("faq"),
      progress: 0.25,
    });
  });

  it("has no anchor above the first section", () => {
    expect(pickAnchor([placed(key("intro"), 50)], 1000)).toBeNull();
  });

  it("prefers the inner of two sections that start together", () => {
    const sections = [placed(key("root", "div"), -400), placed(key("title", "h1"), -400)];
    expect(pickAnchor(sections, 1000)?.key.id).toBe("title");
  });
});

describe("findSection", () => {
  it("matches by id, then by heading text, then by place", () => {
    const here = [
      placed(key("", "h2", "Pricing", 0), 10),
      placed(key("", "h2", "FAQ", 1), 20),
      placed(key("faq"), 30),
    ];
    expect(findSection(here, key("faq"))?.top).toBe(30);
    expect(findSection(here, key("", "h2", "FAQ", 5))?.top).toBe(20);
    expect(findSection(here, key("", "h2", "Changed", 0))?.top).toBe(10);
    expect(findSection(here, key("missing"))).toBeNull();
  });
});

describe("scrollForAnchor", () => {
  it("puts the same section at the top, the same share of the way through", () => {
    const sections = [placed(key("pricing"), 500), placed(key("faq"), 1300)];
    // A quarter of the way from pricing (500 below) to faq (1300 below) is 700 down.
    expect(scrollForAnchor(sections, { key: key("pricing"), progress: 0.25 }, 3000)).toBe(700);
    expect(scrollForAnchor(sections, { key: key("nope"), progress: 0 }, 3000)).toBeNull();
  });
});
