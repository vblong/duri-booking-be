import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Temporal } from "@js-temporal/polyfill";
import {
  dayName,
  dayRange,
  dbValueToLocal,
  formatGermanDate,
  instantToStudioDate,
  isStorableDateTime,
  isValidTimezone,
  localToApiString,
  localToDbString,
  localToDbValue,
  localToGermanString,
  nowInTimezone,
  parseBookingTimeInput,
  parseGermanDateTime,
  parseLocalDate,
  parseLocalDateTime,
  parseStudioDate,
  parseTimeOfDay,
  studioDateDaysAgo,
  studioDayInstants,
} from "../helper/studio_time.js";

describe("parseLocalDateTime", () => {
  test("accepts space and T separators, optional seconds", () => {
    assert.equal(parseLocalDateTime("2026-03-29 15:00").toString(), "2026-03-29T15:00:00");
    assert.equal(parseLocalDateTime("2026-03-29T15:00:30").toString(), "2026-03-29T15:00:30");
  });

  test("keeps times that do not exist in a DST-observing host (no host dependency)", () => {
    assert.equal(parseLocalDateTime("2026-03-29 02:30").toString(), "2026-03-29T02:30:00");
    assert.equal(parseLocalDateTime("2026-03-08 02:30").toString(), "2026-03-08T02:30:00");
  });

  for (const bad of ["", "2026-03-29", "29.03.2026 15:00", "2026-13-01 10:00", "2026-02-30 10:00", "2026-03-29 25:00", null, undefined, 5]) {
    test(`rejects ${JSON.stringify(bad)}`, () => {
      assert.throws(() => parseLocalDateTime(bad));
    });
  }
});

describe("parseGermanDateTime / parseBookingTimeInput", () => {
  test("parses the German admin format", () => {
    assert.equal(parseGermanDateTime("29.03.2026 15:00").toString(), "2026-03-29T15:00:00");
    assert.equal(parseGermanDateTime("01.01.2027 00:05").toString(), "2027-01-01T00:05:00");
  });

  test("rejects other formats and impossible dates", () => {
    for (const bad of ["2026-03-29 15:00", "29.03.2026", "29.3.2026 15:00", "31.02.2026 10:00", "29.03.2026 24:00", null, 3]) {
      assert.throws(() => parseGermanDateTime(bad), undefined, String(bad));
    }
  });

  test("parseBookingTimeInput accepts both formats and gives the same result", () => {
    assert.equal(
      parseBookingTimeInput("29.03.2026 15:00").toString(),
      parseBookingTimeInput("2026-03-29 15:00").toString(),
    );
    assert.throws(() => parseBookingTimeInput("tomorrow"));
    assert.throws(() => parseBookingTimeInput(undefined));
  });
});

describe("localToGermanString / isStorableDateTime", () => {
  test("localToGermanString pads and round-trips with the German parser", () => {
    const local = parseLocalDateTime("2026-03-05 09:07");
    assert.equal(localToGermanString(local), "05.03.2026 09:07");
    assert.equal(parseGermanDateTime(localToGermanString(local)).toString(), "2026-03-05T09:07:00");
  });

  test("isStorableDateTime follows the TIMESTAMP range", () => {
    assert.equal(isStorableDateTime(parseLocalDateTime("2026-11-10 10:00")), true);
    assert.equal(isStorableDateTime(parseLocalDateTime("2038-01-18 23:00")), true);
    assert.equal(isStorableDateTime(parseLocalDateTime("2038-01-19 12:00")), false);
    assert.equal(isStorableDateTime(parseLocalDateTime("2099-12-31 00:00")), false);
    assert.equal(isStorableDateTime(parseLocalDateTime("1969-12-31 00:00")), false);
  });
});

describe("studio calendar dates (analytics, wait-list)", () => {
  test("parseStudioDate: plain date", () => {
    assert.equal(parseStudioDate("2026-11-01", "Europe/Berlin").toString(), "2026-11-01");
  });

  test("parseStudioDate: an instant is read in the studio's timezone, not UTC", () => {
    // A browser in Berlin sends local midnight of Nov 1 as an ISO string
    assert.equal(parseStudioDate("2026-10-31T23:00:00.000Z", "Europe/Berlin").toString(), "2026-11-01");
    // The same instant is still Oct 31 in New York
    assert.equal(parseStudioDate("2026-10-31T23:00:00.000Z", "America/New_York").toString(), "2026-10-31");
    // offsets are honored; winter (+01:00) and summer (+02:00)
    assert.equal(parseStudioDate("2026-11-01T00:30:00+01:00", "Europe/Berlin").toString(), "2026-11-01");
    assert.equal(parseStudioDate("2026-07-01T00:30:00+02:00", "Europe/Berlin").toString(), "2026-07-01");
    assert.equal(parseStudioDate("2026-07-01T00:30:00+02:00", "UTC").toString(), "2026-06-30");
  });

  test("parseStudioDate: a date-time without offset is studio wall-clock", () => {
    assert.equal(parseStudioDate("2026-11-01T00:00:00", "Asia/Tokyo").toString(), "2026-11-01");
    assert.equal(parseStudioDate("2026-11-01 23:59", "Asia/Tokyo").toString(), "2026-11-01");
  });

  test("parseStudioDate: rejects garbage", () => {
    for (const bad of ["", "tomorrow", "01.11.2026", "2026-13-01", "2026-02-30", null, undefined, 5]) {
      assert.throws(() => parseStudioDate(bad, "Europe/Berlin"), undefined, String(bad));
    }
  });

  test("studioDayInstants: normal day is 24 hours, DST days are 23 and 25", () => {
    const hours = ({ start, end }) => (end - start) / 3_600_000;
    assert.equal(hours(studioDayInstants(parseLocalDate("2026-07-10"), "Europe/Berlin")), 24);
    assert.equal(hours(studioDayInstants(parseLocalDate("2026-03-29"), "Europe/Berlin")), 23);
    assert.equal(hours(studioDayInstants(parseLocalDate("2026-10-25"), "Europe/Berlin")), 25);
  });

  test("studioDayInstants: midnight of the studio, expressed as UTC", () => {
    const berlinSummer = studioDayInstants(parseLocalDate("2026-07-10"), "Europe/Berlin");
    assert.equal(berlinSummer.start.toISOString(), "2026-07-09T22:00:00.000Z");
    assert.equal(berlinSummer.end.toISOString(), "2026-07-10T22:00:00.000Z");
    const tokyo = studioDayInstants(parseLocalDate("2026-07-10"), "Asia/Tokyo");
    assert.equal(tokyo.start.toISOString(), "2026-07-09T15:00:00.000Z");
  });

  test("instantToStudioDate: a booking created just after midnight in the studio belongs to that day", () => {
    // 23:30 UTC on Jul 9 is 01:30 on Jul 10 in Berlin
    const created = new Date("2026-07-09T23:30:00.000Z");
    assert.equal(instantToStudioDate(created, "Europe/Berlin").toString(), "2026-07-10");
    assert.equal(instantToStudioDate(created, "UTC").toString(), "2026-07-09");
    assert.equal(instantToStudioDate(created, "America/New_York").toString(), "2026-07-09");
  });

  test("a day range and instantToStudioDate agree at the edges", () => {
    const { start, end } = studioDayInstants(parseLocalDate("2026-03-29"), "Europe/Berlin");
    assert.equal(instantToStudioDate(start, "Europe/Berlin").toString(), "2026-03-29");
    assert.equal(instantToStudioDate(new Date(end.getTime() - 1), "Europe/Berlin").toString(), "2026-03-29");
    assert.equal(instantToStudioDate(end, "Europe/Berlin").toString(), "2026-03-30");
  });

  test("formatGermanDate", () => {
    assert.equal(formatGermanDate(parseLocalDate("2026-03-05")), "05.03.2026");
    assert.equal(formatGermanDate(parseLocalDate("2026-12-31")), "31.12.2026");
  });
});

describe("studioDateDaysAgo", () => {
  const instant = Temporal.Instant.from("2026-11-10T23:50:00Z");

  test("'today' is the studio's calendar day, so 7 days ago differs between studios", () => {
    assert.equal(studioDateDaysAgo("Europe/Berlin", 7, instant).toString(), "2026-11-04"); // already the 11th
    assert.equal(studioDateDaysAgo("Africa/Addis_Ababa", 7, instant).toString(), "2026-11-04");
    assert.equal(studioDateDaysAgo("Pacific/Auckland", 7, instant).toString(), "2026-11-04");
    assert.equal(studioDateDaysAgo("UTC", 7, instant).toString(), "2026-11-03");
    assert.equal(studioDateDaysAgo("Pacific/Honolulu", 7, instant).toString(), "2026-11-03"); // still the 10th
  });

  test("crosses month and year ends", () => {
    assert.equal(studioDateDaysAgo("Europe/Berlin", 7, Temporal.Instant.from("2026-03-02T12:00:00Z")).toString(), "2026-02-23");
    assert.equal(studioDateDaysAgo("Europe/Berlin", 7, Temporal.Instant.from("2027-01-03T12:00:00Z")).toString(), "2026-12-27");
  });

  test("zero days is today in the studio", () => {
    assert.equal(studioDateDaysAgo("Asia/Tokyo", 0, instant).toString(), "2026-11-11");
  });
});

describe("parseLocalDate / parseTimeOfDay", () => {
  test("parseLocalDate ignores a trailing time part", () => {
    assert.equal(parseLocalDate("2026-03-29").toString(), "2026-03-29");
    assert.equal(parseLocalDate("2026-03-29T10:00:00.000Z").toString(), "2026-03-29");
  });

  test("parseLocalDate rejects impossible dates", () => {
    assert.throws(() => parseLocalDate("2026-02-30"));
    assert.throws(() => parseLocalDate("nope"));
  });

  test("parseTimeOfDay", () => {
    assert.equal(parseTimeOfDay("08:30").toString(), "08:30:00");
    assert.equal(parseTimeOfDay("18:00:00").toString(), "18:00:00");
    assert.throws(() => parseTimeOfDay("24:00"));
    assert.throws(() => parseTimeOfDay("8:30"));
  });
});

describe("storage convention (wall-clock stored as UTC)", () => {
  test("localToDbValue / dbValueToLocal round-trip on DST days", () => {
    for (const s of [
      "2026-01-15 09:00",
      "2026-03-29 02:30",
      "2026-03-29 03:30",
      "2026-10-25 02:30",
      "2026-03-08 02:30",
    ]) {
      const local = parseLocalDateTime(s);
      assert.equal(dbValueToLocal(localToDbValue(local)).toString(), local.toString());
    }
  });

  test("localToDbValue writes the wall-clock digits as UTC", () => {
    assert.equal(
      localToDbValue(parseLocalDateTime("2026-07-10 14:30")).toISOString(),
      "2026-07-10T14:30:00.000Z",
    );
  });

  test("localToDbString / localToApiString", () => {
    const local = parseLocalDateTime("2026-03-29 09:05");
    assert.equal(localToDbString(local), "2026-03-29 09:05:00");
    assert.equal(localToApiString(local), "2026-03-29T09:05:00.000Z");
  });
});

describe("nowInTimezone", () => {
  const instant = Temporal.Instant.from("2026-03-29T00:30:00Z");

  test("applies the studio timezone, not the host's", () => {
    assert.equal(nowInTimezone("Europe/Berlin", instant).toString(), "2026-03-29T01:30:00");
    assert.equal(nowInTimezone("America/New_York", instant).toString(), "2026-03-28T20:30:00");
    assert.equal(nowInTimezone("Asia/Tokyo", instant).toString(), "2026-03-29T09:30:00");
  });

  test("handles the Berlin DST jump", () => {
    const after = Temporal.Instant.from("2026-03-29T01:30:00Z");
    assert.equal(nowInTimezone("Europe/Berlin", after).toString(), "2026-03-29T03:30:00");
  });
});

describe("dayName / dayRange / isValidTimezone", () => {
  test("dayName", () => {
    assert.equal(dayName(parseLocalDate("2026-03-29")), "sunday");
    assert.equal(dayName(parseLocalDate("2026-03-30")), "monday");
  });

  test("dayRange is [00:00, next 00:00) regardless of DST", () => {
    const { start, end } = dayRange(parseLocalDate("2026-03-29"));
    assert.equal(start.toString(), "2026-03-29T00:00:00");
    assert.equal(end.toString(), "2026-03-30T00:00:00");
  });

  test("isValidTimezone", () => {
    assert.equal(isValidTimezone("Europe/Berlin"), true);
    assert.equal(isValidTimezone("Mars/Olympus"), false);
  });
});
