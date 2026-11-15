import { useState, type FormEvent } from "react";
import { Circle, FileCode, FileJson, Play, Square, Trash2 } from "lucide-react";

import { InlineMessage } from "@/components/app/InlineMessage";
import { PANEL_INPUT_CLASS, Panel, Section } from "@/components/app/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveFile } from "@/lib/downloads";
import { PRESET_DEVICES } from "@/shared/devices";
import type { Device } from "@/shared/types";
import { replayFileName, replayJson, replayPlaywright } from "../replay/export";
import { describeStep, type Replay, type Step } from "../replay/steps";
import type { Playback } from "../replay/use-replay";
import { SelectField } from "./SelectField";

const SPEEDS = [1, 2, 4] as const;

type ReplayPanelProps = {
  /** The devices on screen, by pane key and name. */
  panes: { key: string; name: string }[];
  devices: readonly Device[];
  recording: boolean;
  steps: Step[];
  /** Null while there is no page to record on. */
  onRecord: (() => void) | null;
  onSave: (name: string) => void;
  onDiscard: () => void;
  replays: Replay[];
  onPlay: (replay: Replay, paneKeys: string[], speed: number) => void;
  onDelete: (name: string) => void;
  playback: Playback | null;
  onStopPlayback: () => void;
};

export function ReplayPanel({
  panes,
  devices,
  recording,
  steps,
  onRecord,
  onSave,
  onDiscard,
  replays,
  onPlay,
  onDelete,
  playback,
  onStopPlayback,
}: ReplayPanelProps) {
  const [name, setName] = useState("");
  const [where, setWhere] = useState("all");
  const [speed, setSpeed] = useState<number>(1);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || steps.length === 0) return;
    onSave(trimmed.slice(0, 60));
    setName("");
  };

  const exportAs = (replay: Replay, kind: "json" | "playwright") => {
    const device = [...devices, ...PRESET_DEVICES].find((d) => d.id === replay.deviceId);
    const [text, extension, type] =
      kind === "json"
        ? [replayJson(replay), "json", "application/json"]
        : [replayPlaywright(replay, device), "spec.ts", "text/typescript"];
    void saveFile(new Blob([text], { type }), replayFileName(replay.name, extension));
  };

  const targets = where === "all" ? panes.map((p) => p.key) : [where];

  return (
    <div className="min-h-0 flex-1 scrollbar-thin space-y-5 overflow-y-auto px-3 py-3">
      <Section
        title="Record steps"
        description="Clicks, typing, ticks, scrolling and page loads in one device, to play back in any of them."
      >
        <Panel className="space-y-3">
          {recording ? (
            <>
              <p className="text-xs font-medium text-red-600 dark:text-red-400" aria-live="polite">
                Recording · {steps.length} {steps.length === 1 ? "step" : "steps"}
              </p>
              {steps.length > 0 && (
                <ol
                  aria-label="Recorded steps"
                  className="text-muted-foreground max-h-40 scrollbar-thin list-decimal space-y-0.5 overflow-y-auto pl-5 text-xs"
                >
                  {steps.map((step, index) => (
                    <li key={index}>{describeStep(step)}</li>
                  ))}
                </ol>
              )}
              <form className="flex gap-2" onSubmit={save}>
                <Input
                  aria-label="Recording name"
                  placeholder="Name, like “Sign up”"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={PANEL_INPUT_CLASS}
                />
                <Button type="submit" size="sm" disabled={!name.trim() || steps.length === 0}>
                  Save
                </Button>
              </form>
              <Button variant="outline" size="sm" className="w-full" onClick={onDiscard}>
                Discard
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              className="w-full"
              disabled={!onRecord}
              onClick={onRecord ?? undefined}
            >
              <Circle className="fill-current text-red-500" />
              Start recording
            </Button>
          )}
        </Panel>
      </Section>

      <Section title="Recordings">
        {replays.length === 0 ? (
          <p className="text-muted-foreground text-xs">Nothing saved yet.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <SelectField
                id="replay-where"
                label="Play in"
                value={where === "all" || panes.some((p) => p.key === where) ? where : "all"}
                onValueChange={setWhere}
                options={[
                  ["all", "Every device"],
                  ...panes.map((p): [string, string] => [p.key, p.name]),
                ]}
              />
              <SelectField
                id="replay-speed"
                label="Speed"
                value={String(speed)}
                onValueChange={(value) => setSpeed(Number(value))}
                options={SPEEDS.map((s): [string, string] => [String(s), `${s}×`])}
              />
            </div>
            <ul className="space-y-2" aria-label="Saved recordings">
              {replays.map((replay) => (
                <li key={replay.name}>
                  <Panel className="flex items-center gap-1 p-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{replay.name}</p>
                      <p className="text-muted-foreground truncate text-[0.6875rem]">
                        {replay.steps.length} steps · {replay.url}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Play ${replay.name}`}
                      disabled={panes.length === 0}
                      onClick={() => onPlay(replay, targets, speed)}
                    >
                      <Play />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Export ${replay.name} as JSON`}
                      onClick={() => exportAs(replay, "json")}
                    >
                      <FileJson />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Export ${replay.name} as a Playwright test`}
                      onClick={() => exportAs(replay, "playwright")}
                    >
                      <FileCode />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${replay.name}`}
                      onClick={() => onDelete(replay.name)}
                    >
                      <Trash2 />
                    </Button>
                  </Panel>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      {playback && (
        <Section title={`Playing “${playback.name}”`}>
          <Panel className="space-y-3">
            <div
              role="progressbar"
              aria-label="Replay progress"
              aria-valuemin={0}
              aria-valuemax={playback.total}
              aria-valuenow={playback.done}
              className="bg-muted h-1.5 overflow-hidden rounded-full"
            >
              <div
                className="bg-primary h-full transition-[width]"
                style={{ width: `${(playback.done / Math.max(1, playback.total)) * 100}%` }}
              />
            </div>
            <p className="text-muted-foreground text-xs" aria-live="polite">
              {playback.done === playback.total
                ? playback.failures.length
                  ? "Finished, with steps that didn't play."
                  : "Finished."
                : `Step ${playback.done + 1} of ${playback.total}`}
            </p>
            {playback.failures.map((failure, index) => (
              <InlineMessage key={index} tone="warning">
                {failure.pane}: {failure.reason}
              </InlineMessage>
            ))}
            <Button variant="outline" size="sm" className="w-full" onClick={onStopPlayback}>
              <Square />
              {playback.done === playback.total ? "Close" : "Stop"}
            </Button>
          </Panel>
        </Section>
      )}
    </div>
  );
}
