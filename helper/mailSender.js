import dayjs from "dayjs";
import { createEvent as icsCreateEvent } from "ics";
import nodemailer from "nodemailer";
import { Constants } from "../consts.js";
import { pool } from "../db/db.js";
import { diManager } from "../main.js";
import { SERVICE_TOKEN } from "../modules/core/service-token.js";
import { convertTZ, formatMinutes } from "./date_helper.js";
import { DateTime } from "luxon"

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
    Price: ${booking?.totalPrice} ${Constants.EURO_SYMBOL}\n
    Duration: ${formatMinutes(
    booking?.totalDuration || booking?.bookingDurationInMinutes,
  )}\n
    By: ${booking?.employee?.name}\n
    Services:\n
    ${serviceText}
  `;
}

export async function getRawBookingTime(bookingId) {
  try {
    const [results] = await pool.execute("SELECT bookingTime, bookingEndTime FROM booking WHERE id = ?", [bookingId])
    return results;
  } catch (err) {
    throw new Error(err);
  }
}

export function getRawBookingTimeParts(inputStr) {
  const parts = inputStr.split(' ');
  const dateParts = parts[0].split('-');
  const timeParts = parts[1].split(':')
  return {
    date: Number.parseInt(dateParts[2]),
    month: Number.parseInt(dateParts[1]) - 1,
    year: Number.parseInt(dateParts[0]),
    hours: Number.parseInt(timeParts[0]),
    minutes: Number.parseInt(timeParts[1]),
    seconds: 0
  }
}

export function dbString2TimezoneDate(timeStr, timezone) {
  const dt = DateTime.fromSQL(timeStr, { zone: timezone });
  const date = dt.toJSDate();
  return date;
}

export async function getBookingTimeWithTimezone(bookingId, timezone) {
  try {
    console.log("get booking with timezone for", bookingId, timezone);
    const results = await getRawBookingTime(bookingId);
    console.log("results =", results);
    if (results.length === 0) throw new Error("Get booking time with timezone: Booking not found");
    const { bookingTime, bookingEndTime } = results[0];
    // console.log('booking time', bookingTime, bookingEndTime);
    // const startTime = convertTZ(new Date(), timezone);    
    // const startTimeParts = getRawBookingTimeParts(bookingTime);
    // console.log(startTimeParts)
    // startTime.setFullYear(startTimeParts.year, startTimeParts.month, startTimeParts.date);
    // startTime.setHours(startTimeParts.hours, startTimeParts.minutes, startTimeParts.seconds);    

    // const endTime = convertTZ(new Date(), timezone);
    // const endTimeParts = getRawBookingTimeParts(bookingEndTime);
    // endTime.setFullYear(endTimeParts.year, endTimeParts.month, endTimeParts.date);
    // endTime.setHours(endTimeParts.hours, endTimeParts.minutes, endTimeParts.seconds);

    const startTime = dbString2TimezoneDate(bookingTime, timezone);
    const endTime = dbString2TimezoneDate(bookingEndTime, timezone);
    console.log('======', startTime, endTime)

    return { startTime, endTime };
  } catch (err) {
    throw new Error(err);
  }
}

export async function createICSBookingEvent(booking, type) {
  // SAMPLE ICS Structure
  const studio = booking?.studio;
  const location = `${studio?.street} ${studio?.streetNumber}, ${studio?.postalCode} ${studio?.city}`;
  const timezonedTime = await getBookingTimeWithTimezone(booking?.id || booking?.generatedBookingId, studio.timezone);
  console.log("the timezoned time", timezonedTime);
  console.log("ICS start", getICSDateArr(timezonedTime.startTime))
  console.log("ICS end", getICSDateArr(timezonedTime.endTime))
  let event = {
    // start: getICSDateArr(booking?.startTime || booking?.bookingTime),
    // end: getICSDateArr(booking?.endTime || booking?.bookingEndTime),
    // startOutputType: "local",
    // endOutputType: "local",
    start: getICSDateArr(timezonedTime.startTime),
    end: getICSDateArr(timezonedTime.endTime),
    startInputType: "utc",
    endInputType: "utc",
    startOutputType: "utc",
    endOutputType: "utc",
    // tzid: studio.timezone,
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

// //////////////////////////////////////////////
// Type: Send booking cancellation
// //////////////////////////////////////////////
// Booking cancel confirmation to customer
export async function sendBookingCancel(recipientEmail, subject, booking) {
  let employeeName = await getEmployeeNameAlias(
    booking?.studio?.id ?? "",
    booking?.employee?.id ?? "",
  );
  if (!employeeName) employeeName = booking?.employee?.name;
  if (!employeeName) employeeName = "Unknown";

  // Create .ics file
  const icsContent = await createICSBookingEvent(booking, "cancel");

  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Dear ${booking.customerName},</p>
    <p>&nbsp;</p>
    <h2>Your booking is cancelled:</h2>
    <ul>
      <li>Time: <strong>${booking.bookingTime ? strToEmailTime(booking.bookingTime + "Z") : ""
      }</strong>
      </li>
      <li>
        By: <strong>${employeeName}</strong>
      </li>
    </ul>
    <p>Click <a href="${process.env.CLIENT_URL}/booking/${booking.id
      }" target="_blank">here</a> to view.</p>
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
  `,
    attachments: [
      {
        filename: "duri-booking.ics",
        content: icsContent,
        contentType: "text/calendar",
      },
    ],
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
    } else {
      console.log("Email sent:", info.response);
    }
  });
}

// Booking cancel confirmation to admin & manager
export async function sendBookingCancelToAdmin(
  recipientEmail,
  subject,
  booking,
) {
  let employeeName = await getEmployeeNameAlias(
    booking?.studio?.id ?? "",
    booking?.employee?.id ?? "",
  );
  if (!employeeName) employeeName = booking?.employee?.name;
  if (!employeeName) employeeName = "Unknown";

  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Chào ${employeeName},</p>
    <p>&nbsp;</p>
    <p>Lịch hẹn sau đây đã bị hủy:</p>
    <ul>
        <li>Khách: <strong>${booking.customerName ?? ""}</strong></li>
        <li>Thời gian: <strong>${booking.bookingTime ? strToEmailTime(booking.bookingTime + "Z") : ""
      } </strong></li>
        <li>Thanh toán: tiền mặt</li>
        <li>Nhân viên: <strong>${employeeName}</strong></li>
        <li>Booking id: <strong>${booking.id}</strong></li>
    </ul>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
  `,
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
    } else {
      console.log("Email sent:", info.response);
    }
  });
}

// //////////////////////////////////////////////
// Type: Send new booking confirmation
// @TODO @deprecated replaced with mail-sender.service.ts
// //////////////////////////////////////////////
// Send new booking confirmation to customer
export async function sendBookingConfirmationEmail(
  recipientEmail,
  subject,
  booking,
) {
  try {
    console.log(
      "Sending booking confirmation email (admin & manager & employee)...",
      recipientEmail,
    );
    let employeeName = await getEmployeeNameAlias(
      booking?.studio?.id,
      booking?.employee?.id,
    );
    if (!employeeName) employeeName = booking?.employee?.name;
    if (!employeeName) employeeName = "Unknown";

    // Service text
    const hierachyServiceList = booking?.services ?? [];
    let serviceListMailContent = `<ul>`;
    hierachyServiceList.forEach((s) => {
      serviceListMailContent += `<li>${s.name}</li>`;
      if (s.serviceExtras.length) {
        serviceListMailContent += `<ul>`;
        s.serviceExtras.forEach((se) => {
          serviceListMailContent += `<li>${se.name}</li>`;
        });
        serviceListMailContent += `</ul>`;
      }
    });
    serviceListMailContent += `</ul>`;

    // Studio text
    const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

    // Email options
    let emailTime = dayjs(booking.startTime).format(DAYJS_DE);
    if (booking.startTimeParse)
      emailTime = dayjs(booking.startTime, booking.startTimeParse).format(
        DAYJS_DE,
      );

    // Create .ics file
    const icsContent = await createICSBookingEvent(booking, "new");

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipientEmail,
      subject: subject,
      html: `    
    <p>Dear ${booking.name},</p>
    <p>&nbsp;</p>
    <p>your booking has been confirmed.</p>
    <ul>
        <li>Date time: <strong>${emailTime}</strong></li>
        <li>Duration: <strong>${formatMinutes(booking.totalDuration)}</strong>
        <li>By: <strong>${employeeName}</strong></li>
        <li>Price: <strong>${booking.totalPrice} ${Constants.EURO_SYMBOL
        }</strong></li>
        <li>Payment: Vor Ort</li>
        <li>Services:${serviceListMailContent}</li>
    </ul>
    <p>&nbsp;</p>
    <p>Click <a href="${process.env.CLIENT_URL}/booking/${booking.generatedBookingId
        }?action=edit" target="_blank">here</a> if you want to reschedule or cancel.</p>
    <p>Please note that canceling is possible until 6 hours before your appointment.</p>
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
    `,
      attachments: [
        {
          filename: "duri-booking.ics",
          content: icsContent,
          contentType: "text/calendar",
        },
      ],
    };
    transporter.sendMail(mailOptions, (error, info) => {
      if (error) {
        console.log("Error:", error);
      } else {
        console.log(`Email sent to ${recipientEmail}:`, info.response);
      }
    });
  } catch (err) {
    throw new Error(err);
  }
}

// Send booking confirmation to admin & manager
// @TODO @deprecated replaced with mail-sender.service.ts
export async function sendBookingConfirmationEmailAdmin(
  recipientEmail,
  recipientName,
  subject,
  booking,
) {
  console.log("Sending booking confirmation email (admin)...", recipientEmail);
  let employeeName = await getEmployeeNameAlias(
    booking?.studio?.id,
    booking?.employee?.id,
  );
  if (!employeeName) employeeName = booking?.employee?.name;
  if (!employeeName) employeeName = "Unknown";

  const hierachyServiceList = booking?.services ?? [];
  let serviceListMailContent = `<ul>`;
  hierachyServiceList.forEach((s) => {
    serviceListMailContent += `<li>${s.name}</li>`;
    if (s.serviceExtras.length) {
      serviceListMailContent += `<ul>`;
      s.serviceExtras.forEach((se) => {
        serviceListMailContent += `<li>${se.name}</li>`;
      });
      serviceListMailContent += `</ul>`;
    }
  });
  serviceListMailContent += `</ul>`;
  // Email options
  let emailTime = dayjs(booking.startTime).format(DAYJS_DE);
  if (booking.startTimeParse)
    emailTime = dayjs(booking.startTime, booking.startTimeParse).format(
      DAYJS_DE,
    );

  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    // text: content,
    html: `
    <p>Chào ${employeeName},</p>
    <p>&nbsp;</p>
    <p>Có một lịch hẹn mới.</p>
    <ul>
        <li>Name: <strong>${booking?.name ?? ""}</strong></li>
        <li>Date time: <strong>${emailTime}</strong></li>
        <li>Duration: <strong>${formatMinutes(booking.totalDuration)}</strong>
        <li>Price: <strong>${booking.totalPrice} ${Constants.EURO_SYMBOL
      }</strong></li>
        <li>Payment: Vor Ort</li>
        <li>Services:${serviceListMailContent}</li>
        ${booking?.dynamicEmployee
        ? "<li>Team member is auto assigned</li>"
        : ""
      }
    </ul>    
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
    `,
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
    } else {
      console.log(`Email sent to ${recipientEmail}:`, info.response);
    }
  });
}

// //////////////////////////////////////////////
// Type: Send booking reschedule confirmation
// TODO: deprecated
// //////////////////////////////////////////////
// Send booking reschedule confirmation to customer
export async function sendBookingEditConfirmation(
  recipientEmail,
  subject,
  booking,
  newTime,
) {
  let employeeName = await getEmployeeNameAlias(
    booking?.studio?.id,
    booking?.employee?.id,
  );
  if (!employeeName) employeeName = booking?.employee?.name;
  if (!employeeName) employeeName = "Unknown";

  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

  // Create .ics file
  const icsContent = await createICSBookingEvent(booking, "update");
  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Dear ${booking.customerName},</p>
    <p>&nbsp;</p>
    <p>Your booking is rescheduled:</p>
    <ul>    
        <li>New time: <strong>${strToEmailTime(newTime)}</strong></li>
        <li>Duration: <strong>${formatMinutes(
      booking.bookingDurationInMinutes,
    )}</strong>
        <li>Price: <strong>${booking.bookingTotalPrice}€</strong></li>
        <li>By: <strong>${employeeName}</strong></li>
    </ul>
    <p>&nbsp;</p>
    <p>Click <a href="${process.env.CLIENT_URL}/booking/${booking.id
      }?action=edit" target="_blank">here</a> if you want to reschedule or cancel.</p>
    <p>Please note that canceling is possible until 6 hours before your appointment.</p>
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
  `,
    attachments: [
      {
        filename: "duri-booking.ics",
        content: icsContent,
        contentType: "text/calendar",
      },
    ],
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
    } else {
      console.log("Email sent:", info.response);
    }
  });
}

// TODO: deprecated
// Send booking reschedule confirmation to admin & manager
export async function sendBookingEditConfirmationAdmin(
  recipientEmail,
  subject,
  booking,
  newTime,
  oldEmployeeId,
) {
  let employeeName = await getEmployeeNameAlias(
    booking?.studio?.id,
    booking?.employee?.id,
  );
  if (!employeeName) employeeName = booking?.employee?.name;
  if (!employeeName) employeeName = "Unknown";

  let oldEmployeeName = null;
  let employeeContent = "";
  if (oldEmployeeId && oldEmployeeId !== booking?.employee?.id) {
    oldEmployeeName = await getEmployeeNameAlias(
      booking?.studio?.id,
      oldEmployeeId,
    );
    employeeContent = `
    <li>Người thực hiện cũ: <s>${oldEmployeeName}</s></li>
    <li>Người thực hiện mới: <strong>${employeeName}</strong></li>
    `;
  }

  const greet = oldEmployeeName
    ? `<p>Chào bạn,</p>`
    : `<p>Chào ${employeeName},</p>`;

  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    html: `
    ${greet}
    <p>&nbsp;</p>
    ${oldEmployeeName
        ? "<p>Lịch hẹn sau đây đã thay đổi</p>"
        : "<p>Có lịch hẹn đã đổi giờ:</p>"
      }
    <ul>
        <li>Khách: <strong>${booking.customerName}</strong></li>
        <li>Giờ cũ: <s>${strToEmailTime(
        booking.bookingTime.replace(" ", "T") + "Z",
      )}</s></li>
        <li>Giờ mới: <strong>${strToEmailTime(newTime)}</strong></li>
        <li>Đơn giá${oldEmployeeName ? " (mới nếu có)" : ""}: <strong>${booking.bookingTotalPrice
      }€</strong></li>
        ${employeeContent}
        <li>Thanh toán: tiền mặt</li>
        <li>Booking id: <strong>${booking.id}</strong></li>
    </ul>
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
  `,
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
    } else {
      console.log("Email sent:", info.response);
    }
  });
}

// //////////////////////////////////////////////
// Send booking team member edit confirmation
// //////////////////////////////////////////////
// Send booking team member edit confirmation to customer
export async function sendBookingTeamMemberEditConfirmation(
  recipientEmail,
  subject,
  booking,
  oldTeamMemberName,
  newTeamMemberName,
) {
  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);
  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Dear ${booking.customerName},</p>
    <p>&nbsp;</p>
    <p>Your booking is changed:</p>
    <ul>
        <li>Your new assigned team member: <strong>${newTeamMemberName}</strong></li>
    </ul>
    <p>&nbsp;</p>
    <p>Click <a href="${process.env.CLIENT_URL}/booking/${booking.id}?action=edit" target="_blank">here</a> if you want to reschedule or cancel.</p>
    <p>Please note that canceling is possible until 6 hours before your appointment.</p>
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
  `,
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
    } else {
      console.log("Email sent:", info.response);
    }
  });
}
export async function sendBookingTeamMemberEditConfirmationToAdmin(
  recipientEmail,
  subject,
  booking,
  oldTeamMemberName,
  newTeamMemberName,
) {
  const d = new Date(booking.bookingTime);
  const pad = (n) => n.toString().padStart(2, "0");
  const bookingTimeInString = `${pad(d.getDate())}.${pad(
    d.getMonth() + 1,
  )}.${pad(d.getFullYear())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // Studio text
  const studioInfo = await getStudioInfoRichText(booking?.studio?.id);

  const mailOptions = {
    from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Xin chào,</p>
    <p>&nbsp;</p>
    <p>Lịch hẹn sau đây có những thay đổi:</p>
    <ul>
        <li>Khách: <strong>${booking.customerName}</strong></li>
        <li>Thời gian: <strong>${bookingTimeInString}</strong></li>
        <li>Người thực hiện cũ: <s>${oldTeamMemberName}</s></li>        
        <li>Người thực hiện mới: <strong>${newTeamMemberName}</strong></li>        
        <li>Booking id: <strong>${booking.id}</strong></li>
    </ul>
    <p>&nbsp;</p>
    ${studioInfo}
    <p>_________________________</p>
    <p>Powered by Duri Booking</p>
  `,
  };
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error:", error);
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
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    const relationship = await studioEmployeeService.getByStudioEmployee(
      studioId,
      employeeId,
    );
    return relationship?.alias ?? null;
  } catch (err) {
    throw new Error(err);
  }
}

// @TODO @deprecated handlebars
export async function getStudioInfoRichText(studioId) {
  try {
    const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
    const studio = await studioService.getById(studioId);
    if (!studio) return "";

    let result = ``;
    if (studio?.name) result += `<p>${studio?.name}</p>`;
    if (studio?.address || studio?.streetNumber)
      result += `<p>${studio?.street ?? ""} ${studio?.streetNumber ?? ""}</p>`;
    if (studio?.postalCode || studio?.city)
      result += `<p>${studio?.postalCode ?? ""} ${studio?.city ?? ""}</p>`;
    if (studio?.phone) result += `<p>Tel: ${studio?.phone}</p>`;
    if (studio?.email) result += `<p>Email: ${studio?.email}</p>`;
    return result;
  } catch (err) {
    throw new Error(err);
  }
}
