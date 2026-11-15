// The pages' side of these messages is inspector() in src/content/mobile-identity.ts.
import type { SyncTarget } from "./interaction-sync";

// Must match INSPECT_STYLES in src/content/mobile-identity.ts.
export const INSPECT_STYLES = [
  "display",
  "position",
  "width",
  "height",
  "margin",
  "padding",
  "border",
  "border-radius",
  "box-sizing",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "color",
  "background-color",
  "text-align",
  "flex-direction",
  "flex-wrap",
  "justify-content",
  "align-items",
  "gap",
  "grid-template-columns",
  "overflow",
  "opacity",
  "z-index",
] as const;

/** What a page reports about an element it outlines. */
export type InspectInfo = {
  target: SyncTarget;
  label: string;
  width: number;
  height: number;
  styles: Record<string, string>;
};

function isInfo(value: unknown): value is InspectInfo {
  const v = value as InspectInfo | null;
  return (
    typeof v === "object" &&
    v !== null &&
    typeof v.label === "string" &&
    typeof v.width === "number" &&
    typeof v.height === "number" &&
    typeof v.styles === "object" &&
    v.styles !== null &&
    Object.values(v.styles).every((s) => typeof s === "string") &&
    typeof v.target === "object" &&
    v.target !== null &&
    Array.isArray(v.target.selectors)
  );
}

export type InspectMessage =
  | { kind: "picked"; info: InspectInfo }
  | { kind: "report"; info: InspectInfo | null }
  | { kind: "exit" };

export function readInspectMessage(data: unknown): InspectMessage | null {
  const d = data as {
    __msimInspected?: unknown;
    __msimInspectReport?: unknown;
    __msimInspectExit?: unknown;
  } | null;
  if (!d || typeof d !== "object") return null;
  if (isInfo(d.__msimInspected)) return { kind: "picked", info: d.__msimInspected };
  if ("__msimInspectReport" in d) {
    return { kind: "report", info: isInfo(d.__msimInspectReport) ? d.__msimInspectReport : null };
  }
  if (d.__msimInspectExit === true) return { kind: "exit" };
  return null;
}

/** The styles whose values aren't the same on every device that found the element. */
export function differingStyles(reports: readonly (InspectInfo | null)[]): Set<string> {
  const found = reports.filter((r): r is InspectInfo => r !== null);
  const differ = new Set<string>();
  if (found.length < 2) return differ;
  for (const name of INSPECT_STYLES) {
    const values = new Set(found.map((r) => r.styles[name] ?? ""));
    if (values.size > 1) differ.add(name);
  }
  return differ;
}

/** The element's styles as a CSS rule, for pasting into a stylesheet. */
export function stylesAsCss(selector: string, styles: Readonly<Record<string, string>>): string {
  const lines = INSPECT_STYLES.filter((name) => styles[name]).map(
    (name) => `  ${name}: ${styles[name]};`,
  );
  return `${selector} {\n${lines.join("\n")}\n}`;
}
