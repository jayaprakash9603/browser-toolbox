import type { Device } from "@/shared/types";
import type { Replay, Step } from "./steps";

/** The recording as a JSON file, which can be read back in. */
export function replayJson(replay: Replay): string {
  return `${JSON.stringify(replay, null, 2)}\n`;
}

const quote = (text: string) => JSON.stringify(text);

function locator(step: Extract<Step, { target: unknown }>): string {
  return `page.locator(${quote(step.target.selectors[0] ?? step.target.tag)}).first()`;
}

function line(step: Step): string {
  switch (step.kind) {
    case "click":
      return `await ${locator(step)}.click();`;
    case "check":
      return `await ${locator(step)}.setChecked(${step.checked});`;
    case "value":
      return step.target.tag === "select"
        ? `await ${locator(step)}.selectOption(${quote(step.value)});`
        : `await ${locator(step)}.fill(${quote(step.value)});`;
    case "scroll":
      return `await page.evaluate((ratio) => window.scrollTo(0, ratio * (document.documentElement.scrollHeight - window.innerHeight)), ${Number(step.ratio.toFixed(4))});`;
    case "navigate":
      return `await page.goto(${quote(step.url)});`;
  }
}

/** A Playwright test that does the same steps, on a page the size and kind of `device`. */
export function replayPlaywright(replay: Replay, device: Device | undefined): string {
  const touch = device?.category === "phone" || device?.category === "tablet";
  const use = device
    ? [
        `viewport: { width: ${device.width}, height: ${device.height} }`,
        `deviceScaleFactor: ${device.dpr}`,
        ...(device.ua ? [`userAgent: ${quote(device.ua)}`] : []),
        ...(touch ? ["isMobile: true", "hasTouch: true"] : []),
      ]
    : [];
  const body = [`await page.goto(${quote(replay.url)});`, ...replay.steps.map(line)];
  return [
    `import { test } from "@playwright/test";`,
    ``,
    `// Recorded in Mobile Simulator${device ? ` on ${device.name}` : ""}.`,
    ...(use.length ? [`test.use({`, ...use.map((u) => `  ${u},`), `});`, ``] : []),
    `test(${quote(replay.name)}, async ({ page }) => {`,
    ...body.map((l) => `  ${l}`),
    `});`,
    ``,
  ].join("\n");
}

/** A name a file can hold. */
export function replayFileName(name: string, extension: string): string {
  const clean =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "steps";
  return `${clean}.${extension}`;
}
