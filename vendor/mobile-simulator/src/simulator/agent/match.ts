import type { Device } from "@/shared/types";
import type { Pane } from "../environments";

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Whether `spec`, an id or a name in any case and spacing, names `device`. */
export function namesDevice(spec: string, device: Device): boolean {
  const wanted = plain(spec);
  return wanted !== "" && (plain(device.id) === wanted || plain(device.name) === wanted);
}

/** The panes `spec` picks: all of them when it's left out, else the ones it names. */
export function pickPanes(panes: readonly Pane[], spec: string | undefined): Pane[] {
  if (spec === undefined) {
    if (panes.length === 0) throw new Error("No device is shown. Call set_devices or open.");
    return [...panes];
  }
  const picked = panes.filter((p) => p.key === spec || namesDevice(spec, p.device));
  if (picked.length) return picked;
  const shown = panes.map((p) => p.device.name).join(", ") || "none";
  throw new Error(`No device shown is called “${spec}”. Shown: ${shown}.`);
}

/** The devices `specs` name, in that order, from every device there is. */
export function pickDevices(all: readonly Device[], specs: readonly string[]): Device[] {
  const picked: Device[] = [];
  const unknown: string[] = [];
  for (const spec of specs) {
    const device = all.find((d) => namesDevice(spec, d));
    if (!device) unknown.push(spec);
    else if (!picked.includes(device)) picked.push(device);
  }
  if (unknown.length) {
    throw new Error(`Unknown devices: ${unknown.join(", ")}. list_devices shows them all.`);
  }
  return picked;
}

/** Whether Chrome knows `zone` as an IANA time zone. */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
