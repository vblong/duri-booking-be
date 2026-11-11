// Single place for booking date/time handling.
//
// Convention (unchanged from the existing data): booking times are stored in the
// database as the studio's WALL-CLOCK time, written as if it were UTC. Everything
// that needs "what time is it in the salon" goes through the functions below and
// works on Temporal.PlainDateTime (no timezone, no host dependency). Nothing here
// reads the host timezone or uses Date local getters.
//
// If storage ever moves to real instants, only dbValueToLocal / localToDbValue /
// localToDbString need to change (they will take the studio timezone).
import { Temporal } from "@js-temporal/polyfill";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

const DAY_NAMES = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

/** "2026-03-29 15:00" | "2026-03-29T15:00:30" -> PlainDateTime. Throws on bad input. */
export function parseLocalDateTime(input) {
  const m = typeof input === "string" ? DATETIME_RE.exec(input.trim()) : null;
  if (!m) throw new Error(`Bad date time format: ${input}`);
  return Temporal.PlainDateTime.from(
    {
      year: Number(m[1]),
      month: Number(m[2]),
      day: Number(m[3]),
      hour: Number(m[4]),
      minute: Number(m[5]),
      second: Number(m[6] ?? 0),
    },
    { overflow: "reject" },
  );
}

/** "29.03.2026 15:00" (German admin UI format) -> PlainDateTime. Throws on bad input. */
export function parseGermanDateTime(input) {
  const m =
    typeof input === "string"
      ? /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(input.trim())
      : null;
  if (!m) throw new Error(`Bad date time format: ${input}`);
  return Temporal.PlainDateTime.from(
    {
      year: Number(m[3]),
      month: Number(m[2]),
      day: Number(m[1]),
      hour: Number(m[4]),
      minute: Number(m[5]),
    },
    { overflow: "reject" },
  );
}

/** Accepts "YYYY-MM-DD HH:mm[:ss]" or "dd.mm.yyyy HH:mm". Throws on bad input. */
export function parseBookingTimeInput(input) {
  if (typeof input === "string" && /^\d{2}\./.test(input.trim()))
    return parseGermanDateTime(input);
  return parseLocalDateTime(input);
}

/** "2026-03-29" (extra time part is ignored) -> PlainDate. Throws on bad input. */
export function parseLocalDate(input) {
  const m = typeof input === "string" ? DATE_RE.exec(input.trim()) : null;
  if (!m) throw new Error(`Bad date format: ${input}`);
  return Temporal.PlainDate.from(
    { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) },
    { overflow: "reject" },
  );
}

/** "08:30" | "08:30:00" -> PlainTime. Throws on bad input. */
export function parseTimeOfDay(input) {
  const m = typeof input === "string" ? TIME_RE.exec(input.trim()) : null;
  if (!m) throw new Error(`Bad time format: ${input}`);
  return Temporal.PlainTime.from(
    { hour: Number(m[1]), minute: Number(m[2]), second: Number(m[3] ?? 0) },
    { overflow: "reject" },
  );
}

/** Date read from the DB (wall-clock stored as UTC) -> studio wall-clock PlainDateTime. */
export function dbValueToLocal(date) {
  return Temporal.Instant.fromEpochMilliseconds(date.getTime())
    .toZonedDateTimeISO("UTC")
    .toPlainDateTime();
}

/** Studio wall-clock PlainDateTime -> Date to write to the DB (wall-clock stored as UTC). */
export function localToDbValue(dateTime) {
  return new Date(dateTime.toZonedDateTime("UTC").epochMilliseconds);
}

/** "YYYY-MM-DD HH:mm:ss" */
export function localToDbString(dateTime) {
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${dateTime.year}-${p(dateTime.month)}-${p(dateTime.day)} ` +
    `${p(dateTime.hour)}:${p(dateTime.minute)}:${p(dateTime.second)}`
  );
}

/** "dd.mm.yyyy HH:mm", the format the admin UI and the confirmation email parser use. */
export function localToGermanString(dateTime) {
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${p(dateTime.day)}.${p(dateTime.month)}.${dateTime.year} ` +
    `${p(dateTime.hour)}:${p(dateTime.minute)}`
  );
}

// booking times are TIMESTAMP columns: 1970-01-01 00:00:01 .. 2038-01-19 03:14:07 UTC
const STORABLE_MIN = Temporal.PlainDateTime.from("1970-01-02T00:00:00");
const STORABLE_MAX = Temporal.PlainDateTime.from("2038-01-18T23:59:59");

/** Can this wall-clock time be written to a booking TIMESTAMP column? */
export function isStorableDateTime(dateTime) {
  return (
    Temporal.PlainDateTime.compare(dateTime, STORABLE_MIN) >= 0 &&
    Temporal.PlainDateTime.compare(dateTime, STORABLE_MAX) <= 0
  );
}

/**
 * Format used by the public API for slots: "YYYY-MM-DDTHH:mm:00.000Z". The trailing
 * "Z" is historical, the value is studio wall-clock time, not UTC.
 */
export function localToApiString(dateTime) {
  return localToDbValue(dateTime).toISOString();
}

/** Current wall-clock time in an IANA timezone. */
export function nowInTimezone(timezone, instant = Temporal.Now.instant()) {
  return instant.toZonedDateTimeISO(timezone).toPlainDateTime();
}

/** The studio's calendar date `days` days before today (today on the studio's calendar). */
export function studioDateDaysAgo(timezone, days, instant = Temporal.Now.instant()) {
  return nowInTimezone(timezone, instant).toPlainDate().subtract({ days });
}

/** "monday" ... "sunday" (matches studioEmployeeWorkingTime.dayOfWeek). */
export function dayName(date) {
  return DAY_NAMES[date.dayOfWeek - 1];
}

/** [start of the day, start of the next day) as PlainDateTime. */
export function dayRange(date) {
  const start = date.toPlainDateTime({ hour: 0, minute: 0 });
  return { start, end: start.add({ days: 1 }) };
}

/** Is `timezone` a valid IANA timezone id? */
export function isValidTimezone(timezone) {
  try {
    Temporal.Now.zonedDateTimeISO(timezone);
    return true;
  } catch {
    return false;
  }
}

/**
 * A calendar date sent by a client for a studio. Accepts "YYYY-MM-DD"; a date-time with
 * an offset or "Z" (e.g. a browser's midnight as ISO string), which is read in the
 * studio's timezone; or a date-time without offset, taken as studio wall-clock time.
 * Throws on anything else.
 */
export function parseStudioDate(input, timezone) {
  const text = typeof input === "string" ? input.trim() : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return parseLocalDate(text);
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i.test(text)) {
    return Temporal.Instant.from(text.replace(" ", "T"))
      .toZonedDateTimeISO(timezone)
      .toPlainDate();
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) {
    return parseLocalDate(text.slice(0, 10));
  }
  throw new Error(`Bad date format: ${input}`);
}

/**
 * The real instants [start of the day, start of the next day) of a studio-local date, for
 * columns that hold true instants such as createdAt. A day can be 23 or 25 hours long.
 */
export function studioDayInstants(date, timezone) {
  const start = date.toZonedDateTime(timezone);
  const end = date.add({ days: 1 }).toZonedDateTime(timezone);
  return {
    start: new Date(start.epochMilliseconds),
    end: new Date(end.epochMilliseconds),
  };
}

/** The studio-local calendar date of a real instant (a Date such as a createdAt value). */
export function instantToStudioDate(date, timezone) {
  return Temporal.Instant.fromEpochMilliseconds(date.getTime())
    .toZonedDateTimeISO(timezone)
    .toPlainDate();
}

/** "dd.MM.yyyy" */
export function formatGermanDate(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(date.day)}.${p(date.month)}.${date.year}`;
}
