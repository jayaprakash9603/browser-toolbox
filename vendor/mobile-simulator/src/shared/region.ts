// Imported by the identity script too, so it must not import anything itself.

/** Where the page's geolocation says the phone is. */
export type GeoSetting = {
  mode: "off" | "here" | "denied" | "unavailable";
  latitude: number;
  longitude: number;
  /** In metres. */
  accuracy: number;
  /** `watchPosition` drives around a loop that starts at the coordinates. */
  moving: boolean;
};

/** The language, time zone and location a device's page sees; empty strings keep the browser's. */
export type RegionIdentity = { language: string; timeZone: string; geo: GeoSetting };

export type Place = {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  language: string;
};

// One place per line reads as a table, which Prettier would break up.
// prettier-ignore
export const PLACES: readonly Place[] = [
  { id: "london", label: "London", latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London", language: "en-GB" },
  { id: "new-york", label: "New York", latitude: 40.7128, longitude: -74.006, timeZone: "America/New_York", language: "en-US" },
  { id: "san-francisco", label: "San Francisco", latitude: 37.7749, longitude: -122.4194, timeZone: "America/Los_Angeles", language: "en-US" },
  { id: "sao-paulo", label: "São Paulo", latitude: -23.5505, longitude: -46.6333, timeZone: "America/Sao_Paulo", language: "pt-BR" },
  { id: "paris", label: "Paris", latitude: 48.8566, longitude: 2.3522, timeZone: "Europe/Paris", language: "fr-FR" },
  { id: "berlin", label: "Berlin", latitude: 52.52, longitude: 13.405, timeZone: "Europe/Berlin", language: "de-DE" },
  { id: "madrid", label: "Madrid", latitude: 40.4168, longitude: -3.7038, timeZone: "Europe/Madrid", language: "es-ES" },
  { id: "dubai", label: "Dubai", latitude: 25.2048, longitude: 55.2708, timeZone: "Asia/Dubai", language: "ar-AE" },
  { id: "bengaluru", label: "Bengaluru", latitude: 12.9716, longitude: 77.5946, timeZone: "Asia/Kolkata", language: "en-IN" },
  { id: "singapore", label: "Singapore", latitude: 1.3521, longitude: 103.8198, timeZone: "Asia/Singapore", language: "en-SG" },
  { id: "beijing", label: "Beijing", latitude: 39.9042, longitude: 116.4074, timeZone: "Asia/Shanghai", language: "zh-CN" },
  { id: "tokyo", label: "Tokyo", latitude: 35.6762, longitude: 139.6503, timeZone: "Asia/Tokyo", language: "ja-JP" },
  { id: "sydney", label: "Sydney", latitude: -33.8688, longitude: 151.2093, timeZone: "Australia/Sydney", language: "en-AU" },
];

export const LANGUAGES: readonly [tag: string, label: string][] = [
  ["en-US", "English (US)"],
  ["en-GB", "English (UK)"],
  ["en-IN", "English (India)"],
  ["es-ES", "Español (España)"],
  ["es-MX", "Español (México)"],
  ["fr-FR", "Français"],
  ["de-DE", "Deutsch"],
  ["it-IT", "Italiano"],
  ["pt-BR", "Português (Brasil)"],
  ["nl-NL", "Nederlands"],
  ["sv-SE", "Svenska"],
  ["pl-PL", "Polski"],
  ["tr-TR", "Türkçe"],
  ["ru-RU", "Русский"],
  ["ar-AE", "العربية"],
  ["he-IL", "עברית"],
  ["hi-IN", "हिन्दी"],
  ["ta-IN", "தமிழ்"],
  ["th-TH", "ไทย"],
  ["vi-VN", "Tiếng Việt"],
  ["id-ID", "Bahasa Indonesia"],
  ["zh-CN", "中文 (简体)"],
  ["zh-TW", "中文 (繁體)"],
  ["ja-JP", "日本語"],
  ["ko-KR", "한국어"],
];

/** `navigator.languages` for a language: the tag, then its bare language when that differs. */
export function languageList(tag: string): string[] {
  const base = tag.split("-")[0]!;
  return base && base !== tag ? [tag, base] : [tag];
}

/** The `Accept-Language` a browser set to `tag` sends. */
export function acceptLanguage(tag: string): string {
  const [first, second] = languageList(tag);
  return second ? `${first},${second};q=0.9` : first!;
}

/** The loop a moving location drives around, in metres, and how fast, in metres a second. */
export const ROUTE_RADIUS = 150;
export const ROUTE_SPEED = 10;
const METRES_PER_DEGREE = 111_320;

/**
 * Where a moving location is `elapsed` ms after it set off from `latitude`/`longitude`: on a
 * circle whose southern point is the start, heading east first. `heading` is in degrees
 * clockwise from north.
 */
export function routePoint(
  latitude: number,
  longitude: number,
  elapsed: number,
): { latitude: number; longitude: number; heading: number; speed: number } {
  const angle = (ROUTE_SPEED * Math.max(0, elapsed)) / 1000 / ROUTE_RADIUS;
  const north = ROUTE_RADIUS * (1 - Math.cos(angle));
  const east = ROUTE_RADIUS * Math.sin(angle);
  const heading = ((Math.atan2(Math.cos(angle), Math.sin(angle)) * 180) / Math.PI + 360) % 360;
  return {
    latitude: latitude + north / METRES_PER_DEGREE,
    longitude: longitude + east / (METRES_PER_DEGREE * Math.cos((latitude * Math.PI) / 180)),
    heading,
    speed: ROUTE_SPEED,
  };
}

/** True when nothing about the region is changed, so pages see the browser's own. */
export function isDefaultRegion(region: RegionIdentity): boolean {
  return !region.language && !region.timeZone && region.geo.mode === "off";
}
