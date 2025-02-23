const nodemailer = require("nodemailer");
const { options } = require("../routes/auth_routes");
// Create a transporter using Gmail
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.GMAIL_EMAIL,
    pass: process.env.GMAIL_APPPASSWORD, // Use an App Password if 2FA is enabled
  },
});

function sendMail(recipientEmail, subject, content) {
  // Email options
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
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
// Send booking cancellation
// //////////////////////////////////////////////
// Booking cancel confirmation to customer
function sendBookingCancel(recipientEmail, subject, booking) {
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Dear ${booking.customerName},</p>
    <p>&nbsp;</p>
    <h2>Your booking is cancelled:</h2>
    <ul>
      <li>Time: <strong>${strToEmailTime(
        booking.bookingTime + "Z"
      )}</strong></li>
      <li>Price: <strong>${booking.totalPrice}€</strong></li>
    </ul>
    <p>&nbsp;</p>
    <p>Henna Nagelstudio</p>
    <p>Blutenburgstraße 45</p>
    <p>80636 München</p>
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

// Booking cancel confirmation to admin & manager
function sendBookingCancelToAdmin(recipientEmail, subject, booking) {
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Chào Henna,</p>
    <p>&nbsp;</p>
    <p>Lịch hẹn sau đây đã bị hủy:</p>
    <ul>
        <li>Khách: <strong>${booking.customerName}</strong></li>
        <li>Thời gian: <strong>${strToEmailTime(
          booking.bookingTime + "Z"
        )}</strong></li>
        <li>Đơn giá: <strong>${booking.totalPrice}€</strong></li>
        <li>Thanh toán: tiền mặt</li>
        <li>Nhân viên: <strong>${booking.employee.name} (${
      booking.employee.email
    })</strong></li>
        <li>Booking id: <strong>${booking.id}</strong></li>
    </ul>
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
// Send booking confirmation
// //////////////////////////////////////////////
// Send booking confirmation to customer
function sendBookingConfirmationEmail(recipientEmail, subject, booking) {
  console.log(
    "Sending booking confirmation email (admin & manager & employee)..."
  );

  // Email options
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
    to: recipientEmail,
    subject: subject,
    html: `    
    <p>Dear ${booking.name},</p>
    <p>&nbsp;</p>
    <p>your booking has been confirmed.</p>
    <ul>
        <li>Date time: <strong>${strToEmailTime(
          booking.startTime
        )}</strong></li>
        <li>Payment: Vor Ort</li>
    </ul>
    <p>&nbsp;</p>
    <p>Click <a href="${process.env.CLIENT_URL}/booking/${
      booking.generatedBookingId
    }" target="_blank">here</a> if you want to reschedule or cancel.</p>
    <p>Please note that canceling is possible until 24 hours before your appointment.</p>
    <p>&nbsp;</p>
    <p>Henna Nagelstudio</p>
    <p>Blutenburgstraße 45</p>
    <p>80636 München</p>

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

// Send booking confirmation to admin & manager
function sendBookingConfirmationEmailAdmin(recipientEmail, subject, booking) {
  console.log("Sending booking confirmation email (admin)...");

  const date = new Date(booking.startTime);
  // Email options
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
    to: recipientEmail,
    subject: subject,
    // text: content,
    html: `
    <p>Chào Henna,</p>
    <p>&nbsp;</p>
    <p>Có một lịch hẹn mới.</p>
    <ul>
        <li>Date time: <strong>${strToEmailTime(
          booking.startTime
        )}</strong></li>
        <li>Payment: Vor Ort</li>
    </ul>
    <p>&nbsp;</p>
    <p>Henna Nagelstudio</p>
    <p>Blutenburgstraße 45</p>
    <p>80636 München</p>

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
// Send booking reschedule confirmation
// //////////////////////////////////////////////
// Send booking reschedule confirmation to customer
function sendBookingEditConfirmation(
  recipientEmail,
  subject,
  booking,
  newTime
) {
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Dear ${booking.customerName},</p>
    <p>&nbsp;</p>
    <p>Your booking is rescheduled:</p>
    <ul>
        <li>New time: <strong>${strToEmailTime(newTime)}</strong></li>
        <li>Price: <strong>${booking.totalPrice}€</strong></li>
    </ul>
    <p>&nbsp;</p>
    <p>Henna Nagelstudio</p>
    <p>Blutenburgstraße 45</p>
    <p>80636 München</p>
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
// Send booking reschedule confirmation to admin & manager
function sendBookingEditConfirmationAdmin(
  recipientEmail,
  subject,
  booking,
  newTime
) {
  const mailOptions = {
    from: process.env.GMAIL_EMAIL,
    to: recipientEmail,
    subject: subject,
    html: `
    <p>Chào Henna,</p>
    <p>&nbsp;</p>
    <p>Có lịch hẹn đã đổi giờ:</p>
    <ul>
        <li>Khách: <strong>${booking.customerName}</strong></li>
        <li>Giờ cũ: <s>${strToEmailTime(booking.bookingTime)}</s></li>
        <li>Giờ mới: <strong>${strToEmailTime(newTime)}</strong></li>
        <li>Đơn giá: <strong>${booking.totalPrice}€</strong></li>
        <li>Thanh toán: tiền mặt</li>
        <li>Booking id: <strong>${booking.id}</strong></li>
    </ul>
    <p>&nbsp;</p>
    <p>Henna Nagelstudio</p>
    <p>Blutenburgstraße 45</p>
    <p>80636 München</p>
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
function strToEmailTime(input) {
  const date = new Date(input);

  const pad = (num) => num.toString().padStart(2, "0");

  const day = pad(date.getUTCDate());
  const month = pad(date.getUTCMonth() + 1); // Months are 0-based
  const year = date.getUTCFullYear();
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());

  const formattedDate = `${day}.${month}.${year} ${hours}:${minutes}`;
  return formattedDate;
}

module.exports = {
  sendMail,
  sendBookingConfirmationEmail,
  sendBookingConfirmationEmailAdmin,
  sendBookingCancelToAdmin,
  sendBookingCancel,
  sendBookingEditConfirmation,
  sendBookingEditConfirmationAdmin,
};
