// Input: "YYYY-MM-DD HH:mm[:ss]"
export function getRawBookingTimeParts(inputStr) {
  const parts = inputStr.split(" ");
  const dateParts = parts[0].split("-");
  const timeParts = parts[1].split(":");
  return {
    date: Number.parseInt(dateParts[2]),
    month: Number.parseInt(dateParts[1]) - 1,
    year: Number.parseInt(dateParts[0]),
    hours: Number.parseInt(timeParts[0]),
    minutes: Number.parseInt(timeParts[1]),
    seconds: 0,
  };
}

// Input: dd.mm.yyyy hh:mm
// Output: Date object
/** @deprecated Builds a UTC Date and callers then mix it with host-local setters. Use parseGermanDateTime from studio_time.js; to be removed. */
export function germanString2Date(input) {
  const [datePart, timePart] = input.split(" ");
  const [day, month, year] = datePart.split(".").map(Number);
  const [hours, minutes] = timePart.split(":").map(Number);
  const date = new Date();
  date.setDate(day);
  date.setMonth(month - 1);
  date.setFullYear(year);
  date.setHours(hours);
  date.setMinutes(minutes);
  return new Date(Date.UTC(year, month - 1, day, hours, minutes));
}

// Input: Date object
// Output: hh.MM.yyyy HH:mm
/** @deprecated Unused. Use localToGermanString from studio_time.js; to be removed. */
export function date2GermanString(date) {
  const pad = (n) => n.toString().padStart(2, "0");

  const day = pad(date.getUTCDate());
  const month = pad(date.getUTCMonth() + 1); // months are 0-indexed
  const year = date.getUTCFullYear();

  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());

  return `${day}.${month}.${year} ${hours}:${minutes}`;
}

// Input: Date object
// output: a string fit database
/** @deprecated Reads a Date with UTC getters, which only matches DBString2Date on a UTC host. Use localToDbString / localToDbValue from studio_time.js; to be removed. */
export function date2DBString(date) {
  const pad = (n) => n.toString().padStart(2, "0");

  const result =
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
      date.getUTCDate(),
    )} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(
      date.getUTCSeconds(),
    )}`;
  return result;
}

// eg: 2025-07-10 14:30 to Date
/** @deprecated Builds the Date in the host timezone. Use parseLocalDateTime from studio_time.js. To be removed. */
export function DBString2Date(timeString) {
  const [datePart, timePart] = timeString.split(" ");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  // month - 1 because months are zero-indexed in JS Date
  const date = new Date(year, month - 1, day, hour, minute);
  return date;
}

/**
 *
 * @deprecated Parses and reads in the host timezone. Use parseLocalDate + dayName from studio_time.js. To be removed.
 * @param {*} dateString : example: "2025-07-29"
 * @returns
 */
export function getISOWeekDate(dateString) {
  const date = new Date(dateString + "T00:00:00"); // Avoid timezone issues
  const weekDateText = {
    1: "monday",
    2: "tuesday",
    3: "wednesday",
    4: "thursday",
    5: "friday",
    6: "saturday",
    7: "sunday",
  };
  // ISO day of week (Monday = 1, Sunday = 7)
  const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay();

  // Thursday of the current week determines the ISO year
  const thursday = new Date(date);
  thursday.setDate(date.getDate() + (4 - dayOfWeek));

  // First Thursday of the ISO year
  const yearStart = new Date(thursday.getFullYear(), 0, 1);
  const firstThursday = new Date(yearStart);
  firstThursday.setDate(
    yearStart.getDate() + ((4 - (yearStart.getDay() || 7) + 7) % 7),
  );

  // Calculate ISO week number
  const weekNumber = Math.ceil(
    ((thursday.getTime() - firstThursday.getTime()) / 86400000 + 1) / 7,
  );

  return {
    isoYear: thursday.getFullYear(),
    isoWeek: weekNumber,
    isoDay: dayOfWeek,
    isoDayTxt: weekDateText[dayOfWeek],
  };
}

export function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

// time1 & time2 are string in format hh:mm:ss or hh:mm (will be converted to hh:mm:ss)
// return -1 if time1 < time2
// return 0 if time1 = time2
// return 1 if time1 > time2
export function compareHours(time1, time2) {
  // Convert "hh:mm" to "hh:mm:ss"
  if (/^\d{2}:\d{2}$/.test(time1)) time1 += ":00";
  if (/^\d{2}:\d{2}$/.test(time2)) time2 += ":00";

  const isValidTime = (time) => {
    // Matches hh:mm:ss where hh = 00–23, mm = 00–59, ss = 00–59
    const regex = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
    return regex.test(time);
  };

  if (!isValidTime(time1) || !isValidTime(time2))
    throw new Error(`Invalid time ${time1} or ${time2}`);

  const toSeconds = (time) => {
    const [h, m, s] = time.split(":").map(Number);
    return h * 3600 + m * 60 + s;
  };

  const time1Secs = toSeconds(time1);
  const time2Secs = toSeconds(time2);
  if (time1Secs < time2Secs) return -1;
  if (time1Secs > time2Secs) return 1;
  return 0;
}

/** @deprecated Unused; cuts days at UTC midnight. Use studioDayInstants / dayRange from studio_time.js if needed again; to be removed. */
export function splitIntoDailyRanges(startTime, endTime) {
  const result = [];

  // Clone dates so we don't modify originals
  let current = new Date(startTime);

  // Helper: returns the end of the current day (23:59:59.999)
  function endOfDay(date) {
    const d = new Date(date);
    d.setUTCHours(23, 59, 59);
    return d;
  }

  // Helper: returns the start of next day (00:00)
  function startOfNextDay(date) {
    const d = new Date(date);
    d.setUTCHours(24, 0, 0, 0); // moves to next day 00:00
    return d;
  }

  while (current < endTime) {
    const dayEnd = endOfDay(current);

    if (dayEnd < endTime) {
      // Middle or first day fully
      result.push([new Date(current), new Date(dayEnd)]);
      current = startOfNextDay(current);
    } else {
      // Last day
      result.push([new Date(current), new Date(endTime)]);
      break;
    }
  }

  return result;
}

/** @deprecated Returns a Date shifted into the host timezone. Use nowInTimezone from studio_time.js. To be removed. */
export function convertTZ(date, tzString) {
  return new Date(
    (typeof date === "string" ? new Date(date) : date).toLocaleString("en-US", {
      timeZone: tzString,
    }),
  );
}

/** @deprecated Builds a host-local Date and callers then treat it as an instant, which is off by the studio's UTC offset on any server not in the studio's timezone. For display use dayjs.utc(timeStr) on the stored wall-clock string; to be removed. */
export function timeString2TimezoneDate(timeStr, timezone) {
  const datetime = convertTZ(new Date(), timezone);
  const timeParts = getRawBookingTimeParts(timeStr);
  datetime.setFullYear(timeParts.year, timeParts.month, timeParts.date);
  datetime.setHours(timeParts.hours, timeParts.minutes, timeParts.seconds);
  return datetime;
}

/** @deprecated Unused; mixes host-local and UTC getters. Use the Temporal fields of studio_time.js values; to be removed. */
export function getDateParts(date, utc = false) {
  const day = utc ? date.getUTCDate() : date.getDate();
  const month = utc ? date.getUTCMonth() : date.getMonth();
  const year = utc ? date.getUTCFullYear() : date.getYear();

  const hours = utc ? date.getUTCHours() : date.getHours();
  const minutes = utc ? date.getUTCMinutes() : date.getMinutes();
  const seconds = utc ? date.getUTCSeconds() : date.getSeconds();

  return { day, month, year, hours, minutes, seconds };
}
