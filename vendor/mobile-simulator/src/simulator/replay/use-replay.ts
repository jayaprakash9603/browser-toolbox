import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import { frameUrl } from "@/lib/header-rules";
import { readReplays, writeReplays } from "@/storage/simulator-store";
import { onOrigin, type Pane } from "../environments";
import { playSteps, type StepResult } from "./player";
import { StepRecorder, type Replay, type Step } from "./steps";

/** How long a page has to say whether a step's element is there. */
const ACK_TIMEOUT_MS = 1000;
const MAX_REPLAYS = 30;

export type Playback = {
  name: string;
  total: number;
  /** Steps finished on every device being played. */
  done: number;
  failures: { pane: string; reason: string }[];
};

type Options = {
  frames: RefObject<Map<string, HTMLIFrameElement>>;
  panes: readonly Pane[];
  spoofUA: boolean;
  paneName: (pane: Pane) => string;
};

/**
 * Records the steps taken in one device, keeps them under their own storage key, and plays
 * them back in any of the devices on screen.
 */
export function useReplay({ frames, panes, spoofUA, paneName }: Options) {
  const [replays, setReplays] = useState<Replay[]>([]);
  useEffect(() => {
    void readReplays().then(setReplays);
  }, []);
  const persist = useCallback((next: Replay[]) => {
    setReplays(next);
    void writeReplays(next).catch(() => undefined);
  }, []);

  const recorder = useRef<StepRecorder | null>(null);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const active = recorder.current;
      if (!active) return;
      const sourceId = [...frames.current].find(([, f]) => f.contentWindow === event.source)?.[0];
      if (!sourceId || !active.add(sourceId, event.data)) return;
      setSteps([...active.steps]);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frames]);

  const startRecording = useCallback((url: string) => {
    recorder.current = new StepRecorder();
    setRecordedUrl(url);
    setSteps([]);
  }, []);

  const discardRecording = useCallback(() => {
    recorder.current = null;
    setSteps(null);
  }, []);

  const panesRef = useRef(panes);
  useEffect(() => {
    panesRef.current = panes;
  });

  const saveRecording = useCallback(
    (name: string) => {
      const active = recorder.current;
      if (!active || !recordedUrl) return;
      const pane = panesRef.current.find((p) => p.key === active.source) ?? panesRef.current[0];
      const replay: Replay = {
        name,
        url: pane ? onOrigin(recordedUrl, pane.origin) : recordedUrl,
        deviceId: pane?.device.id ?? "",
        createdAt: Date.now(),
        steps: active.steps.map((s) => ({ ...s })),
      };
      persist([replay, ...replays.filter((r) => r.name !== name)].slice(0, MAX_REPLAYS));
      discardRecording();
    },
    [recordedUrl, replays, persist, discardRecording],
  );

  const removeReplay = useCallback(
    (name: string) => persist(replays.filter((r) => r.name !== name)),
    [replays, persist],
  );

  const [playback, setPlayback] = useState<Playback | null>(null);
  const playing = useRef<AbortController | null>(null);
  const nextAck = useRef(1);

  /** Tries `step` once in `pane`'s page; true when its element was there. */
  const attempt = useCallback(
    (pane: Pane, step: Step): Promise<boolean> => {
      const target = frames.current.get(pane.key)?.contentWindow;
      if (!target) return Promise.resolve(false);
      if (step.kind === "scroll") {
        target.postMessage(
          { __simScrollApply: true, ratio: step.ratio, section: step.section },
          "*",
        );
        return Promise.resolve(true);
      }
      const id = nextAck.current++;
      const sent =
        step.kind === "navigate"
          ? (() => {
              const url = onOrigin(step.url, pane.origin);
              return {
                kind: "navigate",
                url,
                full: frameUrl(url, pane.device, spoofUA),
                soft: false,
              };
            })()
          : step;
      return new Promise((resolve) => {
        const done = (ok: boolean) => {
          clearTimeout(timer);
          window.removeEventListener("message", onAck);
          resolve(ok);
        };
        const onAck = (event: MessageEvent) => {
          if (event.source !== target) return;
          const ack = (event.data as { __msimReplayAck?: { id?: unknown; ok?: unknown } } | null)
            ?.__msimReplayAck;
          if (ack?.id === id) done(ack.ok === true);
        };
        const timer = setTimeout(() => done(false), ACK_TIMEOUT_MS);
        window.addEventListener("message", onAck);
        target.postMessage({ __msimReplay: { id, step: sent } }, "*");
      });
    },
    [frames, spoofUA],
  );

  const stopPlayback = useCallback(() => {
    playing.current?.abort();
    playing.current = null;
    setPlayback(null);
  }, []);

  const play = useCallback(
    async (replay: Replay, paneKeys: readonly string[], speed: number) => {
      playing.current?.abort();
      const controller = new AbortController();
      playing.current = controller;
      const targets = panesRef.current.filter((p) => paneKeys.includes(p.key));
      setPlayback({ name: replay.name, total: replay.steps.length, done: 0, failures: [] });
      const finished = new Map<number, number>();
      await Promise.all(
        targets.map((pane) =>
          playSteps(replay.steps, {
            speed,
            signal: controller.signal,
            attempt: (step) => attempt(pane, step),
            onStep: (index: number, result: StepResult) => {
              finished.set(index, (finished.get(index) ?? 0) + 1);
              setPlayback((current) => {
                if (!current || controller.signal.aborted) return current;
                let done = 0;
                while ((finished.get(done) ?? 0) >= targets.length) done++;
                return {
                  ...current,
                  done,
                  failures: result.ok
                    ? current.failures
                    : [...current.failures, { pane: paneName(pane), reason: result.reason }],
                };
              });
            },
          }),
        ),
      );
      if (playing.current === controller) playing.current = null;
    },
    [attempt, paneName],
  );

  return {
    replays,
    recording: steps !== null,
    steps: steps ?? [],
    startRecording,
    saveRecording,
    discardRecording,
    removeReplay,
    playback,
    play,
    stopPlayback,
  };
}
