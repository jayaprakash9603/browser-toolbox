import { describe, expect, it } from "vitest";

import { differingStyles, readInspectMessage, stylesAsCss, type InspectInfo } from "./inspector";

const info = (styles: Record<string, string>): InspectInfo => ({
  target: { selectors: ["#cta"], tag: "button", text: "Buy", link: false },
  label: "button#cta",
  width: 100,
  height: 40,
  styles,
});

describe("differingStyles", () => {
  it("names the styles that aren't the same on every device", () => {
    const phone = info({ display: "block", "font-size": "14px", color: "rgb(0, 0, 0)" });
    const tablet = info({ display: "block", "font-size": "18px", color: "rgb(0, 0, 0)" });
    expect([...differingStyles([phone, tablet])]).toEqual(["font-size"]);
  });

  it("leaves out devices that didn't find the element", () => {
    const phone = info({ display: "block" });
    expect(differingStyles([phone, null]).size).toBe(0);
  });
});

describe("readInspectMessage", () => {
  it("reads a picked element, a report and leaving", () => {
    const picked = info({ display: "flex" });
    expect(readInspectMessage({ __msimInspected: picked })).toEqual({
      kind: "picked",
      info: picked,
    });
    expect(readInspectMessage({ __msimInspectReport: null })).toEqual({
      kind: "report",
      info: null,
    });
    expect(readInspectMessage({ __msimInspectExit: true })).toEqual({ kind: "exit" });
    expect(readInspectMessage({ __msimInspected: { label: 1 } })).toBeNull();
    expect(readInspectMessage("hello")).toBeNull();
  });
});

describe("stylesAsCss", () => {
  it("writes a rule in the usual order, skipping empty values", () => {
    expect(stylesAsCss("#cta", { color: "red", display: "block", gap: "" })).toBe(
      "#cta {\n  display: block;\n  color: red;\n}",
    );
  });
});
