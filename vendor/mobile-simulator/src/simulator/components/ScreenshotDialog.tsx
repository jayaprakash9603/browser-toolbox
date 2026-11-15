import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ban, Check, Copy, Download, ImageUp, Trash2, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveFile } from "@/lib/downloads";
import { cn } from "@/lib/utils";
import { frameVariant, frameVariants } from "@/shared/frames";
import type {
  FrameTint,
  ScreenshotSettings,
  ShotFormat,
  ShotRatio,
  ShotStyle,
  TextStyle,
  Watermark,
  WatermarkPosition,
} from "@/shared/types";
import { GRADIENTS, cssGradient } from "../screenshot/backgrounds";
import type { Capture } from "../screenshot/capture";
import { canvasBlob, composeShot, labelText, shotFileName } from "../screenshot/compose";
import { logoDataUrl } from "../screenshot/watermark";

const RATIOS: [ShotRatio, string][] = [
  ["auto", "Auto"],
  ["1:1", "1:1"],
  ["9:16", "9:16"],
  ["4:5", "4:5"],
  ["16:9", "16:9"],
];
const FORMATS: [ShotFormat, string][] = [
  ["png", "PNG"],
  ["jpeg", "JPEG"],
  ["webp", "WebP"],
];
const FONTS: [TextStyle["font"], string][] = [
  ["system", "Sans"],
  ["serif", "Serif"],
  ["mono", "Mono"],
  ["rounded", "Rounded"],
];
const WEIGHTS: [TextStyle["weight"], string][] = [
  ["400", "Regular"],
  ["600", "Bold"],
  ["800", "Heavy"],
];
const PLACES: [TextStyle["place"], string][] = [
  ["below", "Below"],
  ["above", "Above"],
];
const MARK_KINDS: [Watermark["kind"], string][] = [
  ["none", "None"],
  ["text", "Text"],
  ["image", "Logo"],
];
const POSITIONS: [WatermarkPosition, string][] = [
  ["top-left", "Top left"],
  ["center", "Middle"],
  ["top-right", "Top right"],
  ["bottom-left", "Bottom left"],
  ["tiled", "Tiled"],
  ["bottom-right", "Bottom right"],
];
// A checkerboard behind the preview, so a transparent background reads as transparent.
const CHECKERBOARD =
  "repeating-conic-gradient(var(--muted) 0% 25%, transparent 0% 50%) 50% / 16px 16px";

type ScreenshotDialogProps = {
  capture: Capture;
  url: string;
  options: ScreenshotSettings;
  frameColors: Readonly<Record<string, string>>;
  frameTints: Readonly<Record<string, FrameTint>>;
  onOptions: (patch: Partial<ScreenshotSettings>) => void;
  watermark: Watermark;
  onWatermark: (patch: Partial<Watermark>) => void;
  styles: readonly ShotStyle[];
  onSaveStyle: (name: string) => void;
  onApplyStyle: (style: ShotStyle) => void;
  onDeleteStyle: (name: string) => void;
  onFrameColor: (deviceId: string, color: string) => void;
  /** Swaps this shot of what's on screen for one of each whole page. */
  onFullPage: () => void;
  onClose: () => void;
};

export function ScreenshotDialog({
  capture,
  url,
  options,
  frameColors,
  frameTints,
  onOptions,
  watermark,
  onWatermark,
  styles,
  onSaveStyle,
  onApplyStyle,
  onDeleteStyle,
  onFrameColor,
  onFullPage,
  onClose,
}: ScreenshotDialogProps) {
  const [styleName, setStyleName] = useState("");
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const { screens, skipped } = capture;
  const single = screens.length === 1 ? screens[0]!.device : null;
  const colors = single ? frameVariants(single.id) : [];

  useEffect(() => {
    let current = true;
    void composeShot(screens, options, frameColors, frameTints, watermark)
      .then((drawn) => {
        if (!current) return;
        setCanvas(drawn);
        setError(null);
        // A data URL rather than the canvas itself, so the preview scales like any image.
        setPreview(drawn.toDataURL("image/png"));
      })
      .catch((reason: unknown) => {
        if (current) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      current = false;
    };
  }, [screens, options, frameColors, frameTints, watermark]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const names = screens.map((s) => s.device.name);
  const textStyle = options.textStyle;
  const setTextStyle = (patch: Partial<TextStyle>) =>
    onOptions({ textStyle: { ...textStyle, ...patch } });

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    try {
      onWatermark({ kind: "image", image: await logoDataUrl(file) });
    } catch {
      setError("That file couldn't be read as an image.");
    }
  }

  async function save() {
    if (!canvas) return;
    const blob = await canvasBlob(canvas, options.format);
    void saveFile(blob, shotFileName(url, names, options.format));
    onClose();
  }

  async function copy() {
    if (!canvas) return;
    try {
      // The clipboard only takes PNG, whatever format is picked for saving.
      const blob = await canvasBlob(canvas, "png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("The clipboard refused the image. Save it instead.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Screenshot"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-6 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="border-border/70 bg-background flex h-[min(46rem,100%)] w-[min(68rem,100%)] overflow-hidden rounded-xl border shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="flex min-w-0 flex-1 items-center justify-center p-6"
          style={{ background: CHECKERBOARD }}
        >
          {preview ? (
            <img
              src={preview}
              alt="Screenshot preview"
              className="max-h-full max-w-full rounded-md object-contain shadow-sm"
            />
          ) : (
            <span className="text-muted-foreground text-xs">Drawing…</span>
          )}
        </div>

        <div className="border-border/60 flex w-80 shrink-0 flex-col border-l">
          <div className="border-border/60 flex items-center gap-2 border-b px-4 py-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm leading-tight font-semibold">Screenshot</h2>
              <p className="text-muted-foreground truncate text-[0.6875rem]">
                {canvas ? `${canvas.width} × ${canvas.height}` : " "} · {names.join(", ")}
              </p>
            </div>
            <Button
              ref={closeRef}
              variant="plain"
              size="icon-sm"
              className="rounded-full"
              aria-label="Close screenshot"
              onClick={onClose}
            >
              <X />
            </Button>
          </div>

          <div className="min-h-0 flex-1 scrollbar-thin space-y-5 overflow-y-auto px-4 py-4">
            <Field label="Capture">
              <Segmented
                value="screen"
                options={[
                  ["screen", "Visible screen"],
                  ["full", "Full page"],
                ]}
                onChange={(value) => {
                  if (value === "full") onFullPage();
                }}
              />
            </Field>

            <Field label="Background">
              <div className="grid grid-cols-6 gap-1.5">
                {GRADIENTS.map((gradient) => (
                  <Swatch
                    key={gradient.id}
                    label={gradient.label}
                    selected={options.background === gradient.id}
                    style={{ background: cssGradient(gradient) }}
                    onClick={() => onOptions({ background: gradient.id })}
                  />
                ))}
                <Swatch
                  label="Solid colour"
                  selected={options.background === "solid"}
                  style={{ background: options.solidColor }}
                  onClick={() => onOptions({ background: "solid" })}
                />
                <Swatch
                  label="None (transparent)"
                  selected={options.background === "none"}
                  style={{ background: CHECKERBOARD }}
                  onClick={() => onOptions({ background: "none" })}
                >
                  <Ban className="text-muted-foreground size-3.5" />
                </Swatch>
              </div>
              {options.background === "solid" && (
                <label className="mt-2 flex items-center gap-2 text-xs">
                  <input
                    type="color"
                    aria-label="Background colour"
                    value={options.solidColor}
                    onChange={(e) => onOptions({ solidColor: e.target.value })}
                    className="h-7 w-10 cursor-pointer rounded border bg-transparent"
                  />
                  <span className="text-muted-foreground font-mono">{options.solidColor}</span>
                </label>
              )}
              {options.background === "none" && options.format === "jpeg" && (
                <p className="text-muted-foreground mt-1.5 text-[0.6875rem]">
                  JPEG has no transparency, so it is saved on white.
                </p>
              )}
            </Field>

            <Slider
              id="shot-padding"
              label="Padding"
              value={options.padding}
              max={40}
              onChange={(padding) => onOptions({ padding })}
            />
            <Slider
              id="shot-shadow"
              label="Shadow"
              value={options.shadow}
              max={100}
              onChange={(shadow) => onOptions({ shadow })}
            />

            <Field label="Size">
              <Segmented
                value={options.ratio}
                options={RATIOS}
                onChange={(ratio) => onOptions({ ratio })}
              />
            </Field>

            <Field label="Device">
              <SwitchRow
                id="shot-frame"
                label="Show the frame"
                checked={options.frame}
                onChange={(frame) => onOptions({ frame })}
              />
              {single && options.frame && colors.length > 1 && (
                <Select
                  value={frameVariant(single.id, frameColors[single.id])?.color}
                  onValueChange={(color) => onFrameColor(single.id, color)}
                >
                  <SelectTrigger
                    aria-label="Frame colour"
                    className="bg-card mt-2 h-8 w-full rounded-[8px] text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" className="rounded-lg">
                    {colors.map((variant) => (
                      <SelectItem key={variant.color} value={variant.color} className="text-xs">
                        {variant.color}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>

            <Field label="Caption">
              <SwitchRow
                id="shot-caption"
                label="Add a caption"
                checked={options.caption}
                onChange={(caption) => onOptions({ caption })}
              />
              {options.caption && (
                <Input
                  aria-label="Caption text"
                  placeholder="Write a caption"
                  maxLength={120}
                  value={options.captionText}
                  onChange={(e) => onOptions({ captionText: e.target.value })}
                  className="mt-2 h-8 text-xs md:text-xs"
                />
              )}
              <div className="mt-3">
                <SwitchRow
                  id="shot-labels"
                  label="Label each device"
                  checked={options.labels}
                  onChange={(labels) => onOptions({ labels })}
                />
              </div>
              {options.labels &&
                screens.map((shot) => (
                  <Input
                    key={shot.device.id}
                    aria-label={`Label for ${shot.device.name}`}
                    placeholder={labelText(shot, {})}
                    maxLength={80}
                    value={options.labelTexts[shot.device.id] ?? ""}
                    onChange={(e) =>
                      onOptions({
                        labelTexts: { ...options.labelTexts, [shot.device.id]: e.target.value },
                      })
                    }
                    className="mt-2 h-8 text-xs md:text-xs"
                  />
                ))}
            </Field>

            {(options.caption || options.labels) && (
              <Field label="Text style">
                <div className="space-y-2.5">
                  <Segmented
                    label="Font"
                    value={textStyle.font}
                    options={FONTS}
                    onChange={(font) => setTextStyle({ font })}
                  />
                  <Segmented
                    label="Weight"
                    value={textStyle.weight}
                    options={WEIGHTS}
                    onChange={(weight) => setTextStyle({ weight })}
                  />
                  <Segmented
                    label="Place"
                    value={textStyle.place}
                    options={PLACES}
                    onChange={(place) => setTextStyle({ place })}
                  />
                  <Slider
                    id="shot-text-size"
                    label="Text size"
                    value={textStyle.size}
                    min={50}
                    max={200}
                    onChange={(size) => setTextStyle({ size })}
                  />
                  <Slider
                    id="shot-text-opacity"
                    label="Text opacity"
                    value={textStyle.opacity}
                    min={10}
                    max={100}
                    onChange={(opacity) => setTextStyle({ opacity })}
                  />
                  <ColorRow
                    label="Text colour"
                    value={textStyle.color}
                    automatic
                    onChange={(color) => setTextStyle({ color })}
                  />
                </div>
              </Field>
            )}

            <Field label="Watermark">
              <Segmented
                label="Watermark"
                value={watermark.kind}
                options={MARK_KINDS}
                onChange={(kind) => onWatermark({ kind })}
              />
              {watermark.kind === "text" && (
                <Input
                  aria-label="Watermark text"
                  placeholder="© Your company"
                  maxLength={80}
                  value={watermark.text}
                  onChange={(e) => onWatermark({ text: e.target.value })}
                  className="mt-2 h-8 text-xs md:text-xs"
                />
              )}
              {watermark.kind === "image" && (
                <label className="border-border/70 hover:bg-muted/50 mt-2 flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-2 text-xs">
                  {watermark.image ? (
                    <img src={watermark.image} alt="" className="h-7 max-w-16 object-contain" />
                  ) : (
                    <ImageUp className="text-muted-foreground size-4" />
                  )}
                  <span className="flex-1">{watermark.image ? "Change logo" : "Pick a logo"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    aria-label="Watermark logo"
                    className="sr-only"
                    onChange={(e) => void pickLogo(e.target.files?.[0])}
                  />
                </label>
              )}
              {watermark.kind !== "none" && (
                <div className="mt-2.5 space-y-2.5">
                  <div
                    role="radiogroup"
                    aria-label="Watermark position"
                    className="grid grid-cols-3 gap-1"
                  >
                    {POSITIONS.map(([position, label]) => (
                      <button
                        key={position}
                        type="button"
                        role="radio"
                        aria-checked={watermark.position === position}
                        onClick={() => onWatermark({ position })}
                        className={cn(
                          "bg-muted/60 text-muted-foreground rounded-md py-1 text-[0.6875rem] font-medium",
                          watermark.position === position &&
                            "bg-background text-foreground ring-primary ring-1",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <Slider
                    id="shot-mark-size"
                    label="Watermark size"
                    value={watermark.size}
                    min={2}
                    max={30}
                    onChange={(size) => onWatermark({ size })}
                  />
                  <Slider
                    id="shot-mark-opacity"
                    label="Watermark opacity"
                    value={watermark.opacity}
                    min={5}
                    max={100}
                    onChange={(opacity) => onWatermark({ opacity })}
                  />
                  {watermark.kind === "text" && (
                    <ColorRow
                      label="Watermark colour"
                      value={watermark.color}
                      onChange={(color) => onWatermark({ color: color || "#ffffff" })}
                    />
                  )}
                  <SwitchRow
                    id="shot-mark-recordings"
                    label="On recordings too"
                    checked={watermark.recordings}
                    onChange={(recordings) => onWatermark({ recordings })}
                  />
                </div>
              )}
            </Field>

            <Field label="Saved styles">
              {styles.length > 0 && (
                <ul className="mb-2 space-y-1" aria-label="Saved styles">
                  {styles.map((style) => (
                    <li key={style.name} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onApplyStyle(style)}
                        className="hover:bg-muted/60 flex-1 truncate rounded-md px-2 py-1 text-left text-xs"
                      >
                        {style.name}
                      </button>
                      <Button
                        variant="plain"
                        size="icon-sm"
                        aria-label={`Delete style ${style.name}`}
                        onClick={() => onDeleteStyle(style.name)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!styleName.trim()) return;
                  onSaveStyle(styleName.trim());
                  setStyleName("");
                }}
              >
                <Input
                  aria-label="Style name"
                  placeholder="Name this look"
                  maxLength={40}
                  value={styleName}
                  onChange={(e) => setStyleName(e.target.value)}
                  className="h-8 flex-1 text-xs md:text-xs"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={
                    !styleName.trim() ||
                    (styles.length >= 12 && !styles.some((st) => st.name === styleName.trim()))
                  }
                >
                  Keep
                </Button>
              </form>
            </Field>

            <Field label="Format">
              <Segmented
                value={options.format}
                options={FORMATS}
                onChange={(format) => onOptions({ format })}
              />
            </Field>
          </div>

          <div className="border-border/60 space-y-2 border-t px-4 py-3">
            {skipped.length > 0 && (
              <p className="text-muted-foreground text-[0.6875rem] leading-relaxed">
                Left out, as they were scrolled out of view: {skipped.join(", ")}.
              </p>
            )}
            {error && <p className="text-destructive text-[0.6875rem]">{error}</p>}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="twoTone"
                size="sm"
                className="flex-1"
                disabled={!canvas}
                onClick={() => void copy()}
              >
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button size="sm" className="flex-1" disabled={!canvas} onClick={() => void save()}>
                <Download />
                Save
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-muted-foreground mb-2 text-[0.6875rem] font-medium tracking-wide uppercase">
        {label}
      </p>
      {children}
    </div>
  );
}

function Swatch({
  label,
  selected,
  style,
  onClick,
  children,
}: {
  label: string;
  selected: boolean;
  style: React.CSSProperties;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      data-tip={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      style={style}
      className={cn(
        "border-border/70 flex aspect-square items-center justify-center rounded-md border transition-shadow",
        selected && "ring-primary ring-offset-background ring-2 ring-offset-2",
      )}
    >
      {children}
    </button>
  );
}

function Slider({
  id,
  label,
  value,
  min = 0,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <Label
          htmlFor={id}
          className="text-muted-foreground text-[0.6875rem] font-medium tracking-wide uppercase"
        >
          {label}
        </Label>
        <span className="text-muted-foreground text-[0.6875rem] tabular-nums">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-primary w-full"
      />
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="bg-muted/60 flex rounded-lg p-0.5">
      {options.map(([option, label]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "text-muted-foreground flex-1 rounded-md py-1 text-xs font-medium transition-colors",
            value === option && "bg-background text-foreground shadow-sm",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SwitchRow({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="text-[0.8125rem]">
        {label}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** A colour picker; `automatic` adds an Auto choice, stored as an empty value. */
function ColorRow({
  label,
  value,
  automatic = false,
  onChange,
}: {
  label: string;
  value: string;
  automatic?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground flex-1">{label}</span>
      {automatic && (
        <button
          type="button"
          aria-pressed={value === ""}
          onClick={() => onChange("")}
          className={cn(
            "text-muted-foreground rounded-md px-2 py-1 text-[0.6875rem] font-medium",
            value === "" && "bg-muted text-foreground",
          )}
        >
          Auto
        </button>
      )}
      <input
        type="color"
        aria-label={label}
        value={value || "#18181b"}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-10 cursor-pointer rounded border bg-transparent"
      />
    </div>
  );
}
