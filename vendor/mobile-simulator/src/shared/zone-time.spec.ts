import { describe, expect, it } from "vitest";

import {
  dateString,
  fromWallClock,
  fullString,
  isTimeZone,
  readsAsLocal,
  timeString,
  zoneOffset,
} from "./zone-time";

const HOUR = 3_600_000;

describe("zoneOffset", () => {
  it("is fixed where there is no daylight saving", () => {
    expect(zoneOffset(Date.UTC(2024, 0, 10), "Asia/Tokyo")).toBe(9 * HOUR);
    expect(zoneOffset(Date.UTC(2024, 6, 10), "Asia/Kolkata")).toBe(5.5 * HOUR);
  });

  it("follows daylight saving either side of a change", () => {
    // New York moved its clocks forward at 07:00 UTC on 10 March 2024.
    expect(zoneOffset(Date.UTC(2024, 2, 10, 6, 59), "America/New_York")).toBe(-5 * HOUR);
    expect(zoneOffset(Date.UTC(2024, 2, 10, 7, 0), "America/New_York")).toBe(-4 * HOUR);
    expect(zoneOffset(Date.UTC(2024, 6, 1), "Europe/London")).toBe(HOUR);
  });

  it("keeps the seconds' fraction out of the offset", () => {
    expect(zoneOffset(Date.UTC(2024, 0, 10) + 999, "Asia/Tokyo")).toBe(9 * HOUR);
  });
});

describe("fromWallClock", () => {
  it("finds the instant a wall-clock time stands for", () => {
    expect(fromWallClock(Date.UTC(2024, 0, 10, 9, 0), "Asia/Tokyo")).toBe(Date.UTC(2024, 0, 10));
    expect(fromWallClock(Date.UTC(2024, 6, 4, 12, 0), "America/New_York")).toBe(
      Date.UTC(2024, 6, 4, 16, 0),
    );
  });

  it("moves a time skipped by the clocks going forward on by an hour", () => {
    // 02:30 never happened in New York on 10 March 2024.
    const instant = fromWallClock(Date.UTC(2024, 2, 10, 2, 30), "America/New_York");
    expect(instant).toBe(Date.UTC(2024, 2, 10, 7, 30));
  });

  it("takes the earlier of a time shown twice as the clocks go back", () => {
    // 01:30 came round twice in New York on 3 November 2024: first in EDT, then in EST.
    const instant = fromWallClock(Date.UTC(2024, 10, 3, 1, 30), "America/New_York");
    expect(instant).toBe(Date.UTC(2024, 10, 3, 5, 30));
  });
});

describe("strings", () => {
  const instant = Date.UTC(2024, 0, 10, 1, 2, 3);

  it("writes dates the way Date does, in the zone", () => {
    expect(dateString(instant, "Asia/Tokyo")).toBe("Wed Jan 10 2024");
    expect(dateString(instant, "America/Los_Angeles")).toBe("Tue Jan 09 2024");
    expect(timeString(instant, "Asia/Tokyo")).toBe("10:02:03 GMT+0900 (Japan Standard Time)");
    expect(timeString(instant, "Asia/Kolkata")).toMatch(/^06:32:03 GMT\+0530 \(/);
    expect(fullString(instant, "America/Los_Angeles")).toBe(
      "Tue Jan 09 2024 17:02:03 GMT-0800 (Pacific Standard Time)",
    );
  });

  it("gives Invalid Date for an invalid date", () => {
    expect(fullString(NaN, "Asia/Tokyo")).toBe("Invalid Date");
  });
});

describe("readsAsLocal", () => {
  it("reads a date and time with no zone in local time, and the rest as given", () => {
    expect(readsAsLocal("2024-01-10T10:00")).toBe(true);
    expect(readsAsLocal("Jan 10 2024 10:00")).toBe(true);
    expect(readsAsLocal("2024/01/10")).toBe(true);
    expect(readsAsLocal("2024-01-10")).toBe(false);
    expect(readsAsLocal("2024-01-10T10:00Z")).toBe(false);
    expect(readsAsLocal("2024-01-10T10:00:00+09:00")).toBe(false);
    expect(readsAsLocal("Wed, 10 Jan 2024 10:00:00 GMT")).toBe(false);
  });
});

describe("isTimeZone", () => {
  it("knows real zones", () => {
    expect(isTimeZone("Asia/Tokyo")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
  });
});
