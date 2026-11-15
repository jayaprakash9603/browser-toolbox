import { MAX_DELAY_MS, describeStep, type Step } from "./steps";

export type StepResult = { ok: true } | { ok: false; reason: string };

/** How long a step waits for its element to appear. */
export const STEP_TIMEOUT_MS = 8000;
const RETRY_MS = 250;
/** Steps never follow each other faster than this, so the page can react to each. */
const MIN_GAP_MS = 120;

/**
 * Plays steps one after another on one device. `attempt` tries a step once and says whether
 * its element was there; a step that isn't is tried again until it is, or until it times out.
 */
export async function playSteps(
  steps: readonly Step[],
  {
    speed,
    signal,
    attempt,
    onStep,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = () => performance.now(),
  }: {
    speed: number;
    signal: AbortSignal;
    attempt: (step: Step) => Promise<boolean>;
    onStep: (index: number, result: StepResult) => void;
    sleep?: (ms: number) => Promise<unknown>;
    now?: () => number;
  },
): Promise<StepResult[]> {
  const results: StepResult[] = [];
  for (const [index, step] of steps.entries()) {
    if (signal.aborted) break;
    await sleep(Math.max(MIN_GAP_MS, Math.min(MAX_DELAY_MS, step.delay) / speed));
    const started = now();
    let result: StepResult = {
      ok: false,
      reason: `${describeStep(step)}: not found within ${STEP_TIMEOUT_MS / 1000} s`,
    };
    while (!signal.aborted) {
      if (await attempt(step)) {
        result = { ok: true };
        break;
      }
      if (now() - started >= STEP_TIMEOUT_MS) break;
      await sleep(RETRY_MS);
    }
    if (signal.aborted) break;
    results.push(result);
    onStep(index, result);
  }
  return results;
}
