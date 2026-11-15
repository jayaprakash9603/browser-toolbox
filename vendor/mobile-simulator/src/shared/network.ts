// Imported by the identity script too, so it must not import anything itself.

/** How a device's page reaches the network. Speeds are in kilobits a second; 0 is unlimited. */
export type NetworkConditions = {
  offline: boolean;
  /** Added before each request, in milliseconds. */
  latency: number;
  download: number;
  upload: number;
};

export type NetworkPresetId =
  "none" | "fast-4g" | "slow-4g" | "3g" | "slow-3g" | "offline" | "custom";

export const NETWORK_PRESETS: readonly {
  id: NetworkPresetId;
  label: string;
  conditions: NetworkConditions | null;
}[] = [
  { id: "none", label: "No throttling", conditions: null },
  {
    id: "fast-4g",
    label: "Fast 4G",
    conditions: { offline: false, latency: 60, download: 9000, upload: 1500 },
  },
  {
    id: "slow-4g",
    label: "Slow 4G",
    conditions: { offline: false, latency: 150, download: 1600, upload: 750 },
  },
  {
    id: "3g",
    label: "3G",
    conditions: { offline: false, latency: 300, download: 750, upload: 250 },
  },
  {
    id: "slow-3g",
    label: "Slow 3G",
    conditions: { offline: false, latency: 2000, download: 400, upload: 400 },
  },
  {
    id: "offline",
    label: "Offline",
    conditions: { offline: true, latency: 0, download: 0, upload: 0 },
  },
  { id: "custom", label: "Custom", conditions: null },
];

/** What a preset means, with `custom` filled in from the custom speeds. */
export function networkConditions(
  id: string | undefined,
  custom: Omit<NetworkConditions, "offline">,
): NetworkConditions | null {
  if (id === "custom") return { offline: false, ...custom };
  return NETWORK_PRESETS.find((preset) => preset.id === id)?.conditions ?? null;
}

/** "Slow 4G", or the custom speeds spelled out, for the chip under a device. */
export function networkLabel(id: string | undefined, conditions: NetworkConditions | null) {
  if (!conditions) return null;
  if (id !== "custom") return NETWORK_PRESETS.find((preset) => preset.id === id)?.label ?? null;
  const speed = (kbps: number) =>
    kbps === 0 ? "∞" : kbps >= 1000 ? `${+(kbps / 1000).toFixed(1)} Mb/s` : `${kbps} kb/s`;
  return `${speed(conditions.download)} · ${conditions.latency} ms`;
}

/** How long `bytes` take to move at `kbps`, in milliseconds; 0 when unlimited. */
export function transferMs(bytes: number, kbps: number): number {
  return kbps > 0 ? (bytes * 8) / kbps : 0;
}
