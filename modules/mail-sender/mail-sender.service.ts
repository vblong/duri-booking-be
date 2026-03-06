import { transporter } from "../../helper/mailSender.js";
import { diManagerV2 } from "../../main.js";
import { EventBusService } from "../../src/modules/events/event-bus.service.js";
import { EventTypes } from "../../src/modules/events/event-types.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export class MailSenderService {
  register() {
    const eventBusService: EventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
    eventBusService.on(EventTypes.Booking.Created, (data) => {
      console.log("he==== event is listened", data)
    });
  }

  sendResetRandomPasswordEmail(recipient: string[], password: string) {
    const content = `
        <p>Hello,</p>
        <p>&nbsp;</p>        
        <p>Your account's password has been resetted to: <strong>${password}</strong></p>
        <p>It is strongly advised to manually <a href="${process.env.CLIENT_URL}/user-profile/change-password" _target="blank">change your password</a> to a new one.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: "Password reset",
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  sendResetPasswordEmail(recipient: string[], resetUrl: string) {
    const content = `
        <p>Hello,</p>
        <p>&nbsp;</p>        
        <p>You or someone has requested a password reset using your email address.</p>
        <p>Use this link to set new password: </p>
        <p><a href="${resetUrl}" target="_blank">${resetUrl}</a></p>
        <p>The link is valid for 1 hour.</p>
        <p>If you didn't request this, ignore this message.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: "Password reset",
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  // email verification
  sendEmailVerificationEmail(recipient: string[], url: string, name: string) {
    const content = `
        <p>Hi ${name},</p>
        <p>&nbsp;</p>
        <p>Thanks for joining Duri Booking!</p>
        <p>To secure your account and receive important updates, please verify your email address.</p>
        <p>&nbsp;</p>
        <p>Click below to confirm your email:</p>
        <p>&nbsp;</p>
        <p><a href="${url}" target="_blank">${url}</a></p>
        <p>&nbsp;</p>
        <p>The link is valid for 7 days.</p>
        <p>&nbsp;</p>
        <p>If you didn’t create an account, please ignore this message.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Thank you,</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: "Please verify your email",
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  sendEmailVerifiedEmail(recipient: string[], name: string) {
    const content = `
      <p>Hi ${name},</p>
        <p>&nbsp;</p>
        <p>Your email address has been successfully verified.</p>
        <p>&nbsp;</p>
        <p>If you did not request this, please contact our support team.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Thank you,</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: "Email verified",
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  // Invite to be a studio member
  sendStudioMemberInvitationEmail(
    recipient: string[],
    inviter: string,
    studioName: string,
    inviteUrl: string,
  ) {
    const content = `
        <p>Hello,</p>
        <p>&nbsp;</p>
        <p><strong>${inviter}</strong> has invited you to be a member of <strong>${studioName}</strong>.</p>
        <p>Use this link to accept the invitation.</p>
        <p><a href="${inviteUrl}" target="_blank">${inviteUrl}</a></p>
        <p>The link is valid for 7 days.</p>
        <p>If you believe this is a mistake, please ignore this message.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: `Welcome to ${studioName}`,
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  // Notification of studio member invitation accepted
  sendStudioMemberInvitationAcceptanceEmail(
    recipient: string[],
    inviterName: string,
    inviteeName: string,
    studioName: string,
  ) {
    const content = `
        <p>Hi ${inviterName},</p>
        <p>&nbsp;</p>
        <p><strong>${inviteeName}</strong> has accepted to become a member of <strong>${studioName}</strong>.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: `${inviteeName} is now a member of ${studioName}`,
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  // Notification of studio member invitation declined
  sendStudioMemberInvitationDeclineEmail(
    recipient: string[],
    inviterName: string,
    inviteeName: string,
    studioName: string,
  ) {
    const content = `
        <p>Hi ${inviterName},</p>
        <p>&nbsp;</p>
        <p><strong>${inviteeName}</strong> has <i>declined</i> to become a member of <strong>${studioName}</strong>.</p>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: `${inviteeName} has declined membership of ${studioName}`,
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }

  // Send contact email
  sendContactEmail(name: string, contact: string, message: string) {
    const content = `
        <p>Hi day sir,</p>
        <p>&nbsp;</p>
        <p>There is a new potential customer that contacted us.</p>
        <ul>
          <li><p><strong>Name:</strong> ${name}</p></li>
          <li><p><strong>Contact:</strong> ${contact}</p></li>
          <li><p><strong>Message:</strong> ${message}</p></li>
        </ul>
        <p>&nbsp;</p>
        <p>_________________________</p>
        <p>Duri Booking</p>
        `;
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: [process.env.DURI_ADMIN_EMAIL, "duribooking@gmail.com"],
      subject: `New contact`,
      html: content,
    };
    transporter.sendMail(mailOptions, (err: any, info: any) => {
      if (err) {
        throw new Error(err);
      } else {
        console.log("Email sent:", info.response);
      }
    });
  }
}
