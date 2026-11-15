import { useMemo, useState } from "react";

import { PANEL_INPUT_CLASS, Panel, PanelField } from "@/components/app/Section";
import { ToggleRow } from "@/components/app/ToggleRow";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { NETWORK_PRESETS } from "@/shared/network";
import { LANGUAGES, PLACES, ROUTE_RADIUS, ROUTE_SPEED } from "@/shared/region";
import type { Device, Settings } from "@/shared/types";
import { SelectField } from "./SelectField";

const PRESET_OPTIONS: [string, string][] = NETWORK_PRESETS.map(({ id, label, conditions }) => [
  id,
  conditions && !conditions.offline
    ? `${label} (${conditions.latency} ms, ${conditions.download / 1000} Mb/s down)`
    : label,
]);

export type NetworkControlsProps = {
  devices: readonly Device[];
  /** The preset each device is on, by device id. */
  networks: Readonly<Record<string, string>>;
  onNetwork: (deviceId: string, preset: string) => void;
  custom: Settings["customNetwork"];
  onCustom: (custom: Settings["customNetwork"]) => void;
  throttleAll: boolean;
  /** False in the side panel, which the debugger can't reach. */
  throttleAllAvailable: boolean;
  onThrottleAll: (on: boolean) => void;
};

/** A network for each device on screen, and the speeds the Custom one uses. */
export function NetworkControls({
  devices,
  networks,
  onNetwork,
  custom,
  onCustom,
  throttleAll,
  throttleAllAvailable,
  onThrottleAll,
}: NetworkControlsProps) {
  const unique = [...new Map(devices.map((d) => [d.id, d])).values()];
  const anyCustom = unique.some((d) => networks[d.id] === "custom");
  return (
    <Panel className="space-y-4 rounded-lg border-dashed shadow-none">
      {unique.map((device) => (
        <SelectField
          key={device.id}
          id={`tool-network-${device.id}`}
          label={device.name}
          value={networks[device.id] ?? "none"}
          onValueChange={(preset) => onNetwork(device.id, preset)}
          options={PRESET_OPTIONS}
        />
      ))}
      {anyCustom && (
        <div className="grid grid-cols-3 gap-2">
          <SpeedField
            id="tool-network-latency"
            label="Latency (ms)"
            value={custom.latency}
            onChange={(latency) => onCustom({ ...custom, latency })}
          />
          <SpeedField
            id="tool-network-download"
            label="Down (kb/s)"
            value={custom.download}
            onChange={(download) => onCustom({ ...custom, download })}
          />
          <SpeedField
            id="tool-network-upload"
            label="Up (kb/s)"
            value={custom.upload}
            onChange={(upload) => onCustom({ ...custom, upload })}
          />
        </div>
      )}
      <ToggleRow
        id="tool-network-everything"
        label="Slow images, styles and scripts too"
        hint={
          throttleAllAvailable
            ? "Otherwise only fetch and XHR are slowed. Uses Chrome's debugger, which asks for permission the first time and shows a bar saying it's debugging this browser while on."
            : "Not in the side panel. Open the simulator in a tab or full screen."
        }
        disabled={!throttleAllAvailable}
        checked={throttleAll && throttleAllAvailable}
        onChange={onThrottleAll}
      />
    </Panel>
  );
}

function SpeedField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <PanelField label={label} htmlFor={id}>
      <Input
        id={id}
        type="number"
        min={0}
        step={1}
        value={value}
        onChange={(event) => {
          const next = Math.round(Number(event.target.value));
          if (Number.isFinite(next) && next >= 0) onChange(next);
        }}
        className={cn(PANEL_INPUT_CLASS, "tabular-nums")}
      />
    </PanelField>
  );
}

const BROWSER = "__browser";
const MIXED = "__mixed";

export type RegionControlsProps = {
  region: Settings["region"];
  onRegion: (region: Settings["region"]) => void;
};

/** The language, time zone and location the pages see, or a place that sets all three. */
export function RegionControls({ region, onRegion }: RegionControlsProps) {
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);
  const { language, timeZone, geo } = region;
  const place =
    !language && !timeZone && geo.mode === "off"
      ? BROWSER
      : (PLACES.find(
          (p) =>
            p.language === language &&
            p.timeZone === timeZone &&
            geo.mode === "here" &&
            p.latitude === geo.latitude &&
            p.longitude === geo.longitude,
        )?.id ?? MIXED);

  return (
    <Panel className="space-y-4 rounded-lg border-dashed shadow-none">
      <SelectField
        id="tool-region-place"
        label="Place"
        value={place}
        onValueChange={(id) => {
          const found = PLACES.find((p) => p.id === id);
          if (id === BROWSER) {
            onRegion({ language: "", timeZone: "", geo: { ...geo, mode: "off" } });
          } else if (found) {
            onRegion({
              language: found.language,
              timeZone: found.timeZone,
              geo: { ...geo, mode: "here", latitude: found.latitude, longitude: found.longitude },
            });
          }
        }}
        options={[
          [BROWSER, "This computer's"],
          ...PLACES.map((p): [string, string] => [p.id, p.label]),
          ...(place === MIXED ? [[MIXED, "Mixed (set below)"] as [string, string]] : []),
        ]}
        hint="Sets the language, time zone and location together. Changing any of them reloads the pages."
      />
      <SelectField
        id="tool-region-language"
        label="Language"
        value={language || BROWSER}
        onValueChange={(value) => onRegion({ ...region, language: value === BROWSER ? "" : value })}
        options={[
          [BROWSER, "This browser's"],
          ...LANGUAGES.map(([tag, label]): [string, string] => [tag, `${label} · ${tag}`]),
        ]}
      />
      <SelectField
        id="tool-region-zone"
        label="Time zone"
        value={timeZone || BROWSER}
        onValueChange={(value) => onRegion({ ...region, timeZone: value === BROWSER ? "" : value })}
        options={[
          [BROWSER, "This computer's"],
          ...zones.map((zone): [string, string] => [zone, zone.replaceAll("_", " ")]),
        ]}
      />
      <SelectField
        id="tool-region-geo"
        label="Location"
        value={geo.mode}
        onValueChange={(mode) =>
          onRegion({ ...region, geo: { ...geo, mode: mode as typeof geo.mode } })
        }
        options={[
          ["off", "This computer's (asks as usual)"],
          ["here", "At these coordinates"],
          ["denied", "Permission denied"],
          ["unavailable", "Position unavailable"],
        ]}
      />
      {geo.mode === "here" && (
        <div className="grid grid-cols-2 gap-2">
          <CoordinateField
            id="tool-region-latitude"
            label="Latitude"
            value={geo.latitude}
            limit={90}
            onChange={(latitude) => onRegion({ ...region, geo: { ...geo, latitude } })}
          />
          <CoordinateField
            id="tool-region-longitude"
            label="Longitude"
            value={geo.longitude}
            limit={180}
            onChange={(longitude) => onRegion({ ...region, geo: { ...geo, longitude } })}
          />
        </div>
      )}
      {geo.mode === "here" && (
        <ToggleRow
          id="tool-region-moving"
          label="Moving"
          hint={`watchPosition drives a ${ROUTE_RADIUS * 2} m loop from here at ${ROUTE_SPEED * 3.6} km/h, with a new position every second.`}
          checked={geo.moving}
          onChange={(moving) => onRegion({ ...region, geo: { ...geo, moving } })}
        />
      )}
    </Panel>
  );
}

/** Commits on blur or Enter, so a half-typed number doesn't reload the pages. */
function CoordinateField({
  id,
  label,
  value,
  limit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  limit: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = Number(draft);
    if (draft.trim() && Number.isFinite(next) && Math.abs(next) <= limit) onChange(next);
    setDraft(null);
  };
  return (
    <PanelField label={label} htmlFor={id}>
      <Input
        id={id}
        inputMode="decimal"
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        className={cn(PANEL_INPUT_CLASS, "tabular-nums")}
      />
    </PanelField>
  );
}
