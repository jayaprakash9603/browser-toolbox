import { expect, test } from "vitest";

import { toShadowCss } from "./styles";

const SOURCE = `:root{--background:#fff}
.bottom-\\[calc\\(var\\(--rail-bottom\\,0px\\)\\+1rem\\)\\]{bottom:calc(var(--rail-bottom,0px) + 1rem)}
.p-2{padding:.5rem}`;

test("a class name with a rem inside keeps matching its own rule", () => {
  const css = toShadowCss(SOURCE);
  expect(css).toContain(".bottom-\\[calc\\(var\\(--rail-bottom\\,0px\\)\\+1rem\\)\\]{");
});

test("values in rem become pixels, and the theme moves to the host", () => {
  const css = toShadowCss(SOURCE);
  expect(css).toContain("bottom:calc(var(--rail-bottom,0px) + 16px)");
  expect(css).toContain("padding:8px");
  expect(css).toContain(":host{");
});
