// Input: dd.mm.yyyy hh:mm
// Output: Date object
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
export function date2DBString(date) {
  const pad = (n) => n.toString().padStart(2, "0");

  const result =
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
      date.getUTCDate()
    )} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(
      date.getUTCSeconds()
    )}`;
  return result;
}

// eg: 2025-07-10 14:30 to Date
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
    yearStart.getDate() + ((4 - (yearStart.getDay() || 7) + 7) % 7)
  );

  // Calculate ISO week number
  const weekNumber = Math.ceil(
    ((thursday.getTime() - firstThursday.getTime()) / 86400000 + 1) / 7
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
