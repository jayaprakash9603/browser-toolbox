// Imported by the identity script too, so it must not import anything itself. It keeps the
// browser's own `Intl.DateTimeFormat` from before the script wraps it.

const NativeDateTimeFormat = Intl.DateTimeFormat;
const partsFormatters = new Map<string, Intl.DateTimeFormat>();
const nameFormatters = new Map<string, Intl.DateTimeFormat>();

function partsIn(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    formatter = new NativeDateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    partsFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** True for a time zone the browser knows, such as "Asia/Tokyo". */
export function isTimeZone(timeZone: string): boolean {
  try {
    new NativeDateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** How far the zone's clocks are ahead of UTC at the instant `ms`, in milliseconds. */
export function zoneOffset(ms: number, timeZone: string): number {
  if (!Number.isFinite(ms)) return 0;
  const fields: Record<string, string> = {};
  for (const part of partsIn(timeZone).formatToParts(ms)) fields[part.type] = part.value;
  const year = Number(fields.year) * (fields.era === "BC" || fields.era === "B" ? -1 : 1);
  const wall = Date.UTC(
    fields.era === "BC" || fields.era === "B" ? year + 1 : year,
    Number(fields.month) - 1,
    Number(fields.day),
    Number(fields.hour),
    Number(fields.minute),
    Number(fields.second),
  );
  return wall - Math.floor(ms / 1000) * 1000;
}

/**
 * The instant at which the zone's clocks read `wall` (a wall-clock time written as if it were
 * UTC), as `Date` reads local times: a time the clocks show twice is the earlier one, and a time
 * they skip is read with the offset from before the change.
 */
export function fromWallClock(wall: number, timeZone: string): number {
  if (!Number.isFinite(wall)) return NaN;
  const near = zoneOffset(wall, timeZone);
  const offsets = [near, zoneOffset(wall - near, timeZone)];
  const instants = offsets
    .map((offset) => wall - offset)
    .filter((instant) => zoneOffset(instant, timeZone) === wall - instant);
  if (instants.length > 0) return Math.min(...instants);
  return wall - Math.min(...offsets);
}

function zoneName(ms: number, timeZone: string): string {
  let formatter = nameFormatters.get(timeZone);
  if (!formatter) {
    formatter = new NativeDateTimeFormat("en-US", { timeZone, timeZoneName: "long" });
    nameFormatters.set(timeZone, formatter);
  }
  return formatter.formatToParts(ms).find((part) => part.type === "timeZoneName")?.value ?? "";
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number, width = 2) => String(Math.abs(n)).padStart(width, "0");

/** `Date.prototype.toDateString` in the zone: "Wed Jan 10 2024". */
export function dateString(ms: number, timeZone: string): string {
  if (!Number.isFinite(ms)) return "Invalid Date";
  const wall = new Date(ms + zoneOffset(ms, timeZone));
  const year = wall.getUTCFullYear();
  return `${DAYS[wall.getUTCDay()]} ${MONTHS[wall.getUTCMonth()]} ${pad(wall.getUTCDate())} ${year < 0 ? "-" : ""}${pad(year, 4)}`;
}

/** `Date.prototype.toTimeString` in the zone: "10:00:00 GMT+0900 (Japan Standard Time)". */
export function timeString(ms: number, timeZone: string): string {
  if (!Number.isFinite(ms)) return "Invalid Date";
  const offset = zoneOffset(ms, timeZone);
  const wall = new Date(ms + offset);
  const minutes = Math.round(offset / 60_000);
  const sign = minutes < 0 ? "-" : "+";
  const gmt = `GMT${sign}${pad(Math.floor(Math.abs(minutes) / 60))}${pad(Math.abs(minutes) % 60)}`;
  const time = `${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}:${pad(wall.getUTCSeconds())}`;
  return `${time} ${gmt} (${zoneName(ms, timeZone)})`;
}

/** `Date.prototype.toString` in the zone. */
export function fullString(ms: number, timeZone: string): string {
  if (!Number.isFinite(ms)) return "Invalid Date";
  return `${dateString(ms, timeZone)} ${timeString(ms, timeZone)}`;
}

/**
 * True when a date string is read in the machine's local time: a date and time with no zone, or
 * a non-ISO date. A bare ISO date ("2024-01-10") and anything with a zone are read as given.
 */
export function readsAsLocal(text: string): boolean {
  const value = text.trim();
  if (/^[+-]?\d{4,6}(-\d{2}(-\d{2})?)?$/.test(value)) return false;
  return !/(Z|[+-]\d{2}:?\d{2}|\b(GMT|UTC|UT)\b[+-]?\d*)\s*(\(.*\))?$/i.test(value);
}
