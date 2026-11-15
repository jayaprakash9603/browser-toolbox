import { describe, expect, it } from "vitest";

import { savedNamePattern } from "./downloads";

describe("savedNamePattern", () => {
  const matches = (name: string, path: string) => new RegExp(savedNamePattern(name)).test(path);

  it("finds the file at the end of its path, with or without Chrome's number", () => {
    const name = "screenshot-example-com-iphone-2026-10-25.png";
    expect(matches(name, `/Users/me/Downloads/${name}`)).toBe(true);
    expect(matches(name, "C:\\Downloads\\screenshot-example-com-iphone-2026-10-25 (2).png")).toBe(
      true,
    );
  });

  it("doesn't take another file whose name only ends the same way", () => {
    const name = "shot.png";
    expect(matches(name, "/Downloads/my-shot.png")).toBe(false);
    expect(matches(name, "/Downloads/shotXpng")).toBe(false);
  });
});
