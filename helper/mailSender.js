import dayjs from "dayjs";
import { createEvent as icsCreateEvent } from "ics";
import nodemailer from "nodemailer";
import { Constants } from "../consts.js";
import { pool } from "../db/db.js";
import { diManager, diManagerV2 } from "../main.js";
import { DiToken, SERVICE_TOKEN } from "../modules/core/service-token.js";
import { convertTZ, formatMinutes } from "./date_helper.js";
import { DateTime } from "luxon";

export const DAYJS_DE = "dddd, DD.MM.YYYY HH:mm";

// Create a transporter using Gmail
export const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_EMAIL,
    pass: process.env.GMAIL_APPPASSWORD, // Use an App Password if 2FA is enabled
  },
});

function getICSDateArr(date, utc = true) {
  if (typeof date === "string") date = new Date(date);

  const year = utc ? date.getUTCFullYear() : date.getFullYear();
  const month = utc ? date.getUTCMonth() + 1 : date.getMonth() + 1;
  const day = utc ? date.getUTCDate() : date.getDate();
  const hour = utc ? date.getUTCHours() : date.getHours();
  const min = utc ? date.getUTCMinutes() : date.getMinutes();
  return [year, month, day, hour, min];
}

function getICSDescription(booking) {
  let serviceText = "";
  for (const s of booking?.services ?? []) {
    serviceText += `\t- ${s.name}\n`;
    for (const se of s.serviceExtras) {
      serviceText += `\t\t+ ${se.name}\n`;
    }
  }
  return `
    Price: ${booking?.totalPrice || booking?.bookingTotalPrice} ${Constants.EURO_SYMBOL}\n
    Duration: ${formatMinutes(booking?.totalDuration || booking?.bookingDurationInMinutes)}\n
    By: ${booking?.employee?.name ?? ""}\n
    Services:\n
    ${serviceText}\n
    Link: ${process.env.CLIENT_URL}/booking/${booking?.id || booking?.generatedBookingId}
  `;
}

export async function getRawBookingTime(bookingId) {
  try {
    const [results] = await pool.execute(
      "SELECT bookingTime, bookingEndTime FROM booking WHERE id = ?",
      [bookingId],
    );
    return results;
  } catch (err) {
    throw new Error(err);
  }
}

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

// timeStr format: YYYY-MM-DD HH:mm:ss
export function dbString2TimezoneDate(timeStr, timezone) {
  const dt = DateTime.fromSQL(timeStr, { zone: timezone });
  const date = dt.toJSDate();
  return date;
}

export async function getBookingTimeWithTimezone(bookingId, timezone) {
  try {
    const results = await getRawBookingTime(bookingId);
    if (results.length === 0)
      throw new Error("Get booking time with timezone: Booking not found");
    const { bookingTime, bookingEndTime } = results[0];
    const startTime = dbString2TimezoneDate(bookingTime, timezone);
    const endTime = dbString2TimezoneDate(bookingEndTime, timezone);
    return { startTime, endTime };
  } catch (err) {
    throw new Error(err);
  }
}

export async function createICSBookingEvent(booking, type) {
  // SAMPLE ICS Structure
  const studio = booking?.studio;
  const location = `${studio?.street} ${studio?.streetNumber}, ${studio?.postalCode} ${studio?.city}`;
  const timezonedTime = await getBookingTimeWithTimezone(
    booking?.id || booking?.generatedBookingId,
    studio.timezone,
  );
  let event = {
    start: getICSDateArr(timezonedTime.startTime),
    end: getICSDateArr(timezonedTime.endTime),
    startInputType: "utc",
    endInputType: "utc",
    startOutputType: "utc",
    endOutputType: "utc",
    title: `Booking at ${studio?.name}`,
    location: location,
    uid: `booking-${booking?.generatedBookingId || booking?.id
      }@duri-booking.com`,
    sequence: booking?.version ?? 0,
  };
  if (type === "new") {
    event = {
      ...event,
      description: getICSDescription(booking),
      method: "REQUEST",
    };
  } else if (type === "update") {
    event = {
      ...event,
      method: "REQUEST",
    };
  } else if (type === "cancel") {
    event = {
      ...event,
      method: "CANCEL",
    };
  }
  return new Promise((resolve, reject) => {
    icsCreateEvent(event, (error, value) => {
      if (error) return reject(error);
      resolve(value); // value is the .ics content
    });
  });
}

export function sendMail(recipientEmail, subject, content) {
  // Email options
  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    text: content,
  };

  // Send email
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.error("Error sending email:", error);
    } else {
      console.log("Email sent:", info.response);
    }
  });
}

export function strToEmailTime(input) {
  if (!input) return "";
  const date = new Date(input);

  const pad = (num) => num.toString().padStart(2, "0");

  const weekdays = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  const day = pad(date.getUTCDate());
  const month = pad(date.getUTCMonth() + 1); // Months are 0-based
  const year = date.getUTCFullYear();
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());
  const weekday = weekdays[date.getUTCDay()];

  const formattedDate = `${weekday}, ${day}.${month}.${year} ${hours}:${minutes}`;
  return formattedDate;
}

export async function getEmployeeNameAlias(studioId, employeeId) {
  try {
    const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
    const relationship = await studioEmployeeService.getByStudioEmployee(
      studioId,
      employeeId,
    );
    return relationship?.alias ?? null;
  } catch (err) {
    throw new Error(err);
  }
}
