import { describe, expect, it } from "vitest";

import { PRESET_DEVICES } from "@/shared/devices";
import { replayFileName, replayPlaywright } from "./export";
import { playSteps, STEP_TIMEOUT_MS } from "./player";
import { StepRecorder, type Replay, type Step } from "./steps";

const target = (selector: string, text = "") => ({
  selectors: [selector],
  tag: "button",
  text,
  link: false,
});

describe("StepRecorder", () => {
  it("keeps one device's clicks, each field's last value, and where scrolling stopped", () => {
    let t = 0;
    const recorder = new StepRecorder(() => t);
    t = 1000;
    expect(
      recorder.add("phone", { __msimAct: { kind: "click", target: target("#go", "Go") } }),
    ).toBe(true);
    // The other device's echo of the same click is ignored.
    expect(recorder.add("tablet", { __msimAct: { kind: "click", target: target("#go") } })).toBe(
      false,
    );
    t = 1500;
    recorder.add("phone", { __msimAct: { kind: "value", target: target("#q"), value: "h" } });
    t = 1600;
    recorder.add("phone", { __msimAct: { kind: "value", target: target("#q"), value: "hi" } });
    t = 2000;
    recorder.add("phone", { __simScroll: true, ratio: 0.2, section: null });
    recorder.add("phone", { __simScroll: true, ratio: 0.5, section: null });
    expect(recorder.steps).toEqual([
      { kind: "click", target: target("#go", "Go"), delay: 1000 },
      { kind: "value", target: target("#q"), value: "hi", delay: 500 },
      { kind: "scroll", ratio: 0.5, section: null, delay: 400 },
    ]);
  });

  it("leaves out a load a click caused, and keeps one it didn't", () => {
    let t = 0;
    const recorder = new StepRecorder(() => t);
    recorder.add("phone", { __msimAct: { kind: "click", target: target("a") } });
    t = 500;
    recorder.add("phone", { __msimNav: { url: "https://example.com/next", soft: false } });
    t = 9000;
    recorder.add("phone", { __msimNav: { url: "https://example.com/other", soft: false } });
    expect(recorder.steps.map((s) => s.kind)).toEqual(["click", "navigate"]);
    expect(recorder.steps[1]).toMatchObject({ url: "https://example.com/other", delay: 5000 });
  });
});

describe("playSteps", () => {
  const click: Step = { kind: "click", target: target("#go"), delay: 2000 };

  it("waits for each step's element and plays faster at higher speeds", async () => {
    let t = 0;
    const slept: number[] = [];
    let tries = 0;
    const results = await playSteps([click], {
      speed: 4,
      signal: new AbortController().signal,
      attempt: async () => ++tries === 3,
      onStep: () => undefined,
      sleep: async (ms) => {
        slept.push(ms);
        t += ms;
      },
      now: () => t,
    });
    expect(results).toEqual([{ ok: true }]);
    expect(slept[0]).toBe(500);
    expect(tries).toBe(3);
  });

  it("gives up on an element that never comes, with the reason", async () => {
    let t = 0;
    const results = await playSteps([click], {
      speed: 1,
      signal: new AbortController().signal,
      attempt: async () => false,
      onStep: () => undefined,
      sleep: async (ms) => {
        t += ms;
      },
      now: () => t,
    });
    expect(results[0]).toEqual({
      ok: false,
      reason: `Click #go: not found within ${STEP_TIMEOUT_MS / 1000} s`,
    });
  });
});

describe("replayPlaywright", () => {
  it("writes a test with the device's size and each step", () => {
    const replay: Replay = {
      name: "Sign up",
      url: "https://example.com/",
      deviceId: "iphone-17-pro",
      createdAt: 0,
      steps: [
        {
          kind: "value",
          target: { ...target('input[name="email"]'), tag: "input" },
          value: "a@b.c",
          delay: 0,
        },
        { kind: "click", target: target("#submit"), delay: 0 },
      ],
    };
    const device = PRESET_DEVICES.find((d) => d.id === "iphone-17-pro");
    const code = replayPlaywright(replay, device);
    expect(code).toContain("viewport: { width: 402, height: 874 }");
    expect(code).toContain("isMobile: true");
    expect(code).toContain('test("Sign up", async ({ page }) => {');
    expect(code).toContain('await page.goto("https://example.com/");');
    expect(code).toContain('await page.locator("input[name=\\"email\\"]").first().fill("a@b.c");');
    expect(code).toContain('await page.locator("#submit").first().click();');
    expect(replayFileName("Sign up!", "spec.ts")).toBe("sign-up.spec.ts");
  });
});
