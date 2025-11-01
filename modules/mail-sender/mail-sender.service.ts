import { transporter } from "../../helper/mailSender.js";

export class MailSenderService {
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
}
