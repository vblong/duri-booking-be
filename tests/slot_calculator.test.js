import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  computeAvailableSlots,
  hasConflict,
  hasEnoughResources,
} from "../helper/slot_calculator.js";
import {
  parseLocalDate,
  parseLocalDateTime as dt,
  parseTimeOfDay,
} from "../helper/studio_time.js";

const base = {
  date: parseLocalDate("2026-07-10"),
  shiftStart: parseTimeOfDay("09:00"),
  shiftEnd: parseTimeOfDay("12:00"),
  durationMinutes: 60,
  bookings: [],
  now: dt("2026-07-01 08:00"),
};
const times = (slots) => slots.map((s) => s.toString().slice(11, 16));
const busy = (a, b) => ({ start: dt(`2026-07-10 ${a}`), end: dt(`2026-07-10 ${b}`) });
const shift = (from, to) => ({ shiftStart: parseTimeOfDay(from), shiftEnd: parseTimeOfDay(to) });

describe("computeAvailableSlots: working hours", () => {
  test("slots start at the employee's shift start (e.g. 12:00), not earlier", () => {
    const slots = computeAvailableSlots({ ...base, ...shift("12:00", "14:00") });
    assert.deepEqual(times(slots), ["12:00", "12:15", "12:30", "12:45", "13:00"]);
  });

  test("shift not on the hour keeps its own grid", () => {
    const slots = computeAvailableSlots({ ...base, ...shift("10:30", "12:00"), durationMinutes: 30 });
    assert.deepEqual(times(slots), ["10:30", "10:45", "11:00", "11:15", "11:30"]);
  });

  test("empty or inverted shift yields nothing", () => {
    assert.deepEqual(computeAvailableSlots({ ...base, ...shift("12:00", "12:00") }), []);
    assert.deepEqual(computeAvailableSlots({ ...base, ...shift("13:00", "12:00") }), []);
  });
});

describe("computeAvailableSlots: empty day", () => {
  test("15 minute grid until the service no longer fits", () => {
    assert.deepEqual(times(computeAvailableSlots(base)), [
      "09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00",
    ]);
  });

  test("last slot may end exactly at closing", () => {
    assert.deepEqual(times(computeAvailableSlots({ ...base, durationMinutes: 180 })), ["09:00"]);
  });

  test("service longer than the shift yields nothing", () => {
    assert.deepEqual(computeAvailableSlots({ ...base, durationMinutes: 181 }), []);
  });

  test("rejects non positive durations", () => {
    assert.throws(() => computeAvailableSlots({ ...base, durationMinutes: 0 }));
  });
});

describe("computeAvailableSlots: no small gaps after a booking", () => {
  test("after a booking ending 10:00 the next slots are 10:00, 10:30, 10:45 (never 10:15)", () => {
    const slots = computeAvailableSlots({
      ...base,
      ...shift("08:00", "12:00"),
      durationMinutes: 30,
      bookings: [busy("09:00", "10:00")],
    });
    assert.deepEqual(times(slots), [
      "08:00", "08:15", "08:30",
      "10:00", "10:30", "10:45", "11:00", "11:15", "11:30",
    ]);
  });

  test("off-grid booking end is used as is, followed by end + 30", () => {
    const slots = computeAvailableSlots({
      ...base,
      durationMinutes: 30,
      bookings: [busy("10:00", "10:40")],
    });
    assert.deepEqual(times(slots), ["09:00", "09:15", "09:30", "10:40", "11:10", "11:25"]);
  });

  test("a booking right at the shift start: first slot is its end", () => {
    const slots = computeAvailableSlots({ ...base, bookings: [busy("09:00", "10:00")] });
    assert.deepEqual(times(slots), ["10:00", "10:30", "10:45", "11:00"]);
  });

  test("two back-to-back bookings behave like one", () => {
    const slots = computeAvailableSlots({
      ...base,
      durationMinutes: 30,
      bookings: [busy("09:00", "09:30"), busy("09:30", "10:30")],
    });
    assert.deepEqual(times(slots).slice(0, 2), ["10:30", "11:00"]);
  });

  test("overlapping bookings are merged", () => {
    const slots = computeAvailableSlots({
      ...base,
      durationMinutes: 30,
      bookings: [busy("09:00", "10:00"), busy("09:30", "10:15")],
    });
    assert.equal(times(slots)[0], "10:15");
  });

  test("a booking that ends before the shift starts does not shift the grid", () => {
    const slots = computeAvailableSlots({
      ...base,
      bookings: [{ start: dt("2026-07-09 20:00"), end: dt("2026-07-10 08:50") }],
    });
    assert.deepEqual(times(slots).slice(0, 3), ["09:00", "09:15", "09:30"]);
  });

  test("a booking from the previous evening that runs into the shift blocks the start", () => {
    const slots = computeAvailableSlots({
      ...base,
      durationMinutes: 30,
      bookings: [{ start: dt("2026-07-09 22:00"), end: dt("2026-07-10 09:30") }],
    });
    assert.deepEqual(times(slots).slice(0, 2), ["09:30", "10:00"]);
  });

  test("gap between two bookings is offered only when the service fits", () => {
    const bookings = [busy("09:00", "10:00"), busy("10:45", "12:00")];
    assert.deepEqual(times(computeAvailableSlots({ ...base, durationMinutes: 45, bookings })), ["10:00"]);
    assert.deepEqual(computeAvailableSlots({ ...base, durationMinutes: 50, bookings }), []);
  });
});

describe("computeAvailableSlots: internal and multi-day bookings", () => {
  test("a vacation covering the whole day removes every slot", () => {
    const slots = computeAvailableSlots({
      ...base,
      bookings: [{ start: dt("2026-07-08 00:00"), end: dt("2026-07-12 23:59") }],
    });
    assert.deepEqual(slots, []);
  });

  test("a vacation that starts later that day only removes the rest of the day", () => {
    const slots = computeAvailableSlots({
      ...base,
      durationMinutes: 30,
      bookings: [{ start: dt("2026-07-10 11:00"), end: dt("2026-07-14 00:00") }],
    });
    assert.equal(times(slots).at(-1), "10:30");
  });

  test("a vacation ending mid-morning leaves the rest bookable from its end", () => {
    const slots = computeAvailableSlots({
      ...base,
      durationMinutes: 30,
      bookings: [{ start: dt("2026-07-05 00:00"), end: dt("2026-07-10 10:00") }],
    });
    assert.deepEqual(times(slots).slice(0, 3), ["10:00", "10:30", "10:45"]);
  });
});

describe("computeAvailableSlots: time", () => {
  test("slots in the past (studio time) are removed, including 'now' itself", () => {
    const slots = computeAvailableSlots({ ...base, now: dt("2026-07-10 09:30") });
    assert.deepEqual(times(slots).slice(0, 2), ["09:45", "10:00"]);
  });

  test("whole day in the past yields nothing", () => {
    assert.deepEqual(computeAvailableSlots({ ...base, now: dt("2026-07-11 00:00") }), []);
  });

  test("DST transition day uses plain wall-clock arithmetic", () => {
    const slots = computeAvailableSlots({
      ...base,
      ...shift("08:00", "09:00"),
      date: parseLocalDate("2026-03-29"),
      now: dt("2026-03-01 00:00"),
      durationMinutes: 30,
    });
    assert.deepEqual(times(slots), ["08:00", "08:15", "08:30"]);
  });
});

describe("hasConflict", () => {
  const bookings = [busy("10:00", "11:00")];

  test("overlap", () => {
    assert.equal(hasConflict(dt("2026-07-10 10:30"), 30, bookings), true);
    assert.equal(hasConflict(dt("2026-07-10 09:30"), 60, bookings), true);
    assert.equal(hasConflict(dt("2026-07-10 09:00"), 180, bookings), true);
  });

  test("touching ranges do not conflict", () => {
    assert.equal(hasConflict(dt("2026-07-10 09:00"), 60, bookings), false);
    assert.equal(hasConflict(dt("2026-07-10 11:00"), 30, bookings), false);
  });

  test("multi-day internal booking conflicts with any time inside it", () => {
    const vacation = [{ start: dt("2026-07-08 00:00"), end: dt("2026-07-12 00:00") }];
    assert.equal(hasConflict(dt("2026-07-10 10:00"), 60, vacation), true);
    assert.equal(hasConflict(dt("2026-07-12 10:00"), 60, vacation), false);
  });
});

describe("hasEnoughResources", () => {
  const stock3 = { chair: { stock: 3, required: 1 } };
  const use = (a, b, n = 1) => ({ ...busy(a, b), used: { chair: n } });

  test("4 employees but 3 devices: the 4th concurrent booking is refused", () => {
    const bookings = [use("10:00", "11:00"), use("10:00", "11:00"), use("10:00", "11:00")];
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, stock3, bookings), false);
    assert.equal(hasEnoughResources(dt("2026-07-10 10:30"), 30, stock3, bookings), false);
  });

  test("still available while only 2 of 3 are in use", () => {
    const bookings = [use("10:00", "11:00"), use("10:00", "11:00")];
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, stock3, bookings), true);
  });

  test("free again once the others are over", () => {
    const bookings = [use("10:00", "11:00"), use("10:00", "11:00"), use("10:00", "11:00")];
    assert.equal(hasEnoughResources(dt("2026-07-10 11:00"), 60, stock3, bookings), true);
    assert.equal(hasEnoughResources(dt("2026-07-10 09:00"), 60, stock3, bookings), true);
  });

  test("sequential bookings are not added together (peak usage, not sum)", () => {
    const stock1 = { chair: { stock: 1, required: 1 } };
    const bookings = [use("09:00", "09:30"), use("09:30", "10:00"), use("10:00", "10:30")];
    assert.equal(hasEnoughResources(dt("2026-07-10 10:30"), 60, stock1, bookings), true);
    assert.equal(hasEnoughResources(dt("2026-07-10 09:00"), 90, stock1, bookings), false);
  });

  test("peak can occur after the slot start", () => {
    const stock2 = { chair: { stock: 2, required: 1 } };
    const bookings = [use("10:30", "11:00", 2)];
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, stock2, bookings), false);
  });

  test("a service needing 2 units", () => {
    const need2 = { chair: { stock: 3, required: 2 } };
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, need2, [use("10:00", "11:00")]), true);
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, need2, [use("10:00", "11:00", 2)]), false);
  });

  test("stock lower than what one service needs is never available", () => {
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, { chair: { stock: 1, required: 2 } }, []), false);
  });

  test("bookings that do not use the resource are ignored; no requirements always pass", () => {
    const other = [{ ...busy("10:00", "11:00"), used: { lamp: 5 } }];
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, stock3, other), true);
    assert.equal(hasEnoughResources(dt("2026-07-10 10:00"), 60, {}, other), true);
  });
});
