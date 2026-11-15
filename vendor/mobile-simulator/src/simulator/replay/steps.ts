import { z } from "zod";

import { readNavReport, readSyncAction } from "../interaction-sync";

const targetSchema = z.object({
  selectors: z.array(z.string()),
  tag: z.string(),
  text: z.string(),
  link: z.boolean(),
});

const anchorSchema = z.object({
  key: z.object({ id: z.string(), tag: z.string(), text: z.string(), index: z.number() }),
  progress: z.number(),
});

/** `delay` is how long the person paused before the step, in milliseconds. */
export const stepSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("click"), target: targetSchema, delay: z.number() }),
  z.object({
    kind: z.literal("check"),
    target: targetSchema,
    checked: z.boolean(),
    delay: z.number(),
  }),
  z.object({
    kind: z.literal("value"),
    target: targetSchema,
    value: z.string(),
    delay: z.number(),
  }),
  z.object({
    kind: z.literal("scroll"),
    ratio: z.number(),
    section: anchorSchema.nullable(),
    delay: z.number(),
  }),
  z.object({ kind: z.literal("navigate"), url: z.string(), delay: z.number() }),
]);

export const replaySchema = z.object({
  name: z.string().min(1).max(60),
  /** The page the recording started on. */
  url: z.string(),
  /** The device it was recorded in. */
  deviceId: z.string(),
  createdAt: z.number(),
  steps: z.array(stepSchema),
});

export type Step = z.infer<typeof stepSchema>;
export type Replay = z.infer<typeof replaySchema>;

/** Longest pause kept between steps; a longer one was someone looking away. */
export const MAX_DELAY_MS = 5000;
/** A page load this soon after a click is that click's doing, not a step of its own. */
const CLICK_LOAD_MS = 2500;

/**
 * Turns what one device's page reports into steps: clicks, ticks, typing (each field's last
 * value), where scrolling came to rest, and loads that no click caused.
 */
export class StepRecorder {
  readonly steps: Step[] = [];
  /** The device being recorded: the first one anything happens in. */
  source: string | null = null;
  private last: number;
  private lastClick = -Infinity;

  constructor(private readonly now: () => number = () => performance.now()) {
    this.last = now();
  }

  private delay(): number {
    const t = this.now();
    const delay = Math.min(MAX_DELAY_MS, Math.round(t - this.last));
    this.last = t;
    return delay;
  }

  /** Takes in one message from `sourceId`'s page; true when the steps changed. */
  add(sourceId: string, data: unknown): boolean {
    if (this.source !== null && sourceId !== this.source) return false;
    const previous = this.steps.at(-1);

    const action = readSyncAction(data);
    if (action) {
      this.source = sourceId;
      if (
        action.kind === "value" &&
        previous?.kind === "value" &&
        previous.target.selectors[0] === action.target.selectors[0]
      ) {
        previous.value = action.value;
        this.last = this.now();
        return true;
      }
      if (action.kind === "click") this.lastClick = this.now();
      this.steps.push({ ...action, delay: this.delay() });
      return true;
    }

    const scroll = data as { __simScroll?: unknown; ratio?: unknown; section?: unknown } | null;
    if (scroll?.__simScroll === true && typeof scroll.ratio === "number") {
      this.source = sourceId;
      const section = anchorSchema.safeParse(scroll.section);
      const at = { ratio: scroll.ratio, section: section.success ? section.data : null };
      if (previous?.kind === "scroll") {
        Object.assign(previous, at);
        this.last = this.now();
      } else {
        this.steps.push({ kind: "scroll", ...at, delay: this.delay() });
      }
      return true;
    }

    const nav = readNavReport(data);
    if (nav && !nav.soft && this.source !== null) {
      if (this.now() - this.lastClick < CLICK_LOAD_MS) return false;
      this.steps.push({ kind: "navigate", url: nav.url, delay: this.delay() });
      return true;
    }
    return false;
  }
}

/** A short description of a step, for the list and for errors. */
export function describeStep(step: Step): string {
  const what = (target: { text: string; selectors: string[]; tag: string }) =>
    target.text ? `“${target.text.slice(0, 40)}”` : (target.selectors[0] ?? target.tag);
  switch (step.kind) {
    case "click":
      return `Click ${what(step.target)}`;
    case "check":
      return `${step.checked ? "Tick" : "Untick"} ${what(step.target)}`;
    case "value":
      return `Type “${step.value.slice(0, 30)}” in ${what(step.target)}`;
    case "scroll":
      return `Scroll ${Math.round(step.ratio * 100)}% down`;
    case "navigate":
      return `Open ${step.url}`;
  }
}
