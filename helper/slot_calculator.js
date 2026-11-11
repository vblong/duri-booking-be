import { Temporal } from "@js-temporal/polyfill";

const cmp = Temporal.PlainDateTime.compare;
const minDt = (a, b) => (cmp(a, b) <= 0 ? a : b);
const maxDt = (a, b) => (cmp(a, b) >= 0 ? a : b);

/** Sorted, merged busy intervals clipped to [from, to]; touching intervals are merged. */
function mergeBusy(bookings, from, to) {
  const clipped = bookings
    .map((b) => ({ start: maxDt(b.start, from), end: minDt(b.end, to) }))
    .filter((b) => cmp(b.start, b.end) < 0)
    .sort((a, b) => cmp(a.start, b.start));
  const merged = [];
  for (const b of clipped) {
    const last = merged[merged.length - 1];
    if (last && cmp(b.start, last.end) <= 0) {
      if (cmp(b.end, last.end) > 0) last.end = b.end;
    } else {
      merged.push({ start: b.start, end: b.end });
    }
  }
  return merged;
}

/**
 * Pure availability calculation on studio wall-clock time (PlainDateTime).
 *
 * Slots are generated inside the employee's working hours, never the salon's.
 * Busy time (customer bookings and internal ones such as vacation, which may span
 * several days) splits the shift into free segments. Inside each segment:
 *  - the first segment starts at the shift start; candidates every `intervalMinutes`
 *  - a segment that follows a booking starts at that booking's end. Candidates are the
 *    end itself, then end + minGapMinutes and every interval after, so a 15 minute
 *    hole (which nobody can book) is never created next to a booking.
 * A slot must be in the future and the whole service must fit in the segment.
 *
 * @param {object} p
 * @param {Temporal.PlainDate} p.date
 * @param {Temporal.PlainTime} p.shiftStart employee working hours
 * @param {Temporal.PlainTime} p.shiftEnd employee working hours
 * @param {number} p.durationMinutes
 * @param {{start: Temporal.PlainDateTime, end: Temporal.PlainDateTime}[]} p.bookings
 * @param {Temporal.PlainDateTime} p.now current wall-clock time in the studio
 * @param {number} [p.intervalMinutes]
 * @param {number} [p.minGapMinutes]
 * @returns {Temporal.PlainDateTime[]} ascending, unique
 */
export function computeAvailableSlots({
  date,
  shiftStart,
  shiftEnd,
  durationMinutes,
  bookings,
  now,
  intervalMinutes = 15,
  minGapMinutes = 30,
}) {
  if (!(durationMinutes > 0)) throw new Error("durationMinutes must be > 0");
  if (!(intervalMinutes > 0)) throw new Error("intervalMinutes must be > 0");

  const open = date.toPlainDateTime(shiftStart);
  const close = date.toPlainDateTime(shiftEnd);
  if (cmp(open, close) >= 0) return [];

  const busy = mergeBusy(bookings, open, close);
  const segments = [];
  let cursor = open;
  let afterBooking = false;
  for (const b of busy) {
    if (cmp(cursor, b.start) < 0)
      segments.push({ start: cursor, end: b.start, afterBooking });
    cursor = b.end;
    afterBooking = true;
  }
  if (cmp(cursor, close) < 0)
    segments.push({ start: cursor, end: close, afterBooking });

  const slots = [];
  for (const seg of segments) {
    const firstStep = seg.afterBooking ? minGapMinutes : intervalMinutes;
    for (let offset = 0; ; offset = offset === 0 ? firstStep : offset + intervalMinutes) {
      const start = seg.start.add({ minutes: offset });
      if (cmp(start.add({ minutes: durationMinutes }), seg.end) > 0) break;
      if (cmp(start, now) > 0) slots.push(start);
    }
  }
  return slots;
}

/** True when [start, start + durationMinutes) overlaps any booking. */
export function hasConflict(start, durationMinutes, bookings) {
  const end = start.add({ minutes: durationMinutes });
  return bookings.some((b) => cmp(start, b.end) < 0 && cmp(b.start, end) < 0);
}

/**
 * Can a service needing `required` resources run during [start, start + duration)?
 *
 * Usage is checked at every moment of the interval, so bookings that touch the slot
 * but never overlap each other are not added together.
 *
 * @param {Temporal.PlainDateTime} start
 * @param {number} durationMinutes
 * @param {{[resourceId: string]: {stock: number, required: number}}} required
 * @param {{start: Temporal.PlainDateTime, end: Temporal.PlainDateTime,
 *          used: {[resourceId: string]: number}}[]} bookings
 */
export function hasEnoughResources(start, durationMinutes, required, bookings) {
  const end = start.add({ minutes: durationMinutes });
  const overlapping = bookings.filter(
    (b) => cmp(start, b.end) < 0 && cmp(b.start, end) < 0,
  );
  // Usage only increases when a booking starts, so the peak is at one of these moments.
  const moments = [
    start,
    ...overlapping
      .map((b) => b.start)
      .filter((t) => cmp(t, start) > 0 && cmp(t, end) < 0),
  ];

  for (const [resourceId, { stock, required: need }] of Object.entries(required)) {
    for (const t of moments) {
      const used = overlapping
        .filter((b) => cmp(b.start, t) <= 0 && cmp(t, b.end) < 0)
        .reduce((sum, b) => sum + (b.used[resourceId] ?? 0), 0);
      if (used + need > stock) return false;
    }
  }
  return true;
}
