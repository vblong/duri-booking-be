import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import handlebars from "handlebars";
import fs from "node:fs";
import path from "node:path";
import { Constants } from "../../consts.js";
import { formatMinutes } from "../../helper/date_helper.js";
import {
  createICSBookingEvent,
  getBookingTimeWithTimezone,
  getEmployeeNameAlias,
  transporter,
} from "../../helper/mailSender.js";
import { diManager, diManagerV2 } from "../../main.js";
import { LANGUAGE } from "../../src/enums/language.enum.js";
import { EventBusService } from "../../src/modules/events/event-bus.service.js";
import { EventTypes } from "../../src/modules/events/event-types.js";
import {
  NotificationChannel,
  NotificationEventType,
} from "../../src/modules/notification-preferences/notification-preferences.model.js";
import { t } from "../../src/modules/translation/translate.service.js";
import { DiToken, SERVICE_TOKEN } from "../core/service-token.js";
import { NotificationPreferencesService } from "../../src/modules/notification-preferences/notification-preferences.service.js";
import { StudioSettingsService } from "../../src/modules/studio-settings/studio-settings.service.js";
import { StudioSetting } from "../../src/modules/studio-settings/studio-settings.model.js";
import { Booking } from "../../src/modules/booking/booking_model.js";
dayjs.extend(utc);
dayjs.extend(timezone);

export class MailSenderService {
  private readonly DAYJS_DE = "dddd, DD.MM.YYYY HH:mm";

  // A stored wall-clock time ("YYYY-MM-DD HH:mm[:ss]", e.g. the old time of a rescheduled
  // booking) is already the time to show. Parse and format it as UTC so no timezone shift
  // happens, whatever timezone the server runs in. (The previous code converted it as if
  // it were an instant, which showed it 1-2 hours late on a UTC server.)
  private formatWallClock(timeStr: string): string | null {
    const parsed = dayjs.utc(timeStr);
    return parsed.isValid() ? parsed.format(this.DAYJS_DE) : null;
  }

  register() {
    const eventBusService: EventBusService = diManagerV2.get(
      SERVICE_TOKEN.EVENT_BUS,
    );
    // One listener per action: each failure is logged on its own and none blocks another
    eventBusService.on(EventTypes.Booking.Created, (data) =>
      this.sendBookingConfirmationEmail(data),
    );
    eventBusService.on(EventTypes.Booking.Created, (data) =>
      this.sendBookingConfirmationEmailEmployee(data),
    );

    eventBusService.on(EventTypes.Booking.Cancelled, (data) =>
      this.sendBookingCancellationEmail(data),
    );
    eventBusService.on(EventTypes.Booking.Cancelled, (data) =>
      this.sendBookingCancellationEmailEmployee(data),
    );

    eventBusService.on(EventTypes.Booking.Rescheduled, (data) =>
      this.sendBookingRescheduleEmail(data),
    );
    eventBusService.on(EventTypes.Booking.Rescheduled, (data) =>
      this.sendBookingRescheduleEmailEmployee(data),
    );

    eventBusService.on(EventTypes.Booking.EmployeeChanged, (data) =>
      this.sendBookingEmployeeChangedEmail(data),
    );
    eventBusService.on(EventTypes.Booking.EmployeeChanged, (data) =>
      this.sendBookingEmployeeChangedEmail(data, true),
    );
  }

  renderTemplate(templateName: string, language: string, data: any) {
    const filePath = path.join(
      `./src/resources/email-templates/${templateName}`,
      `${language}.hbs`,
    );
    const source = fs.readFileSync(filePath, "utf8");
    const template = handlebars.compile(source);
    return template(data);
  }

  async sendBookingConfirmationEmail(booking: any) {
    if (!booking?.email) return; // No email to send to

    // Employee name
    let employeeName = await getEmployeeNameAlias(
      booking?.studio?.id,
      booking?.employee?.id,
    );
    if (!employeeName?.length) employeeName = booking?.employee?.name;
    if (!employeeName?.length) employeeName = "Unknown";

    // Time
    let emailTime = dayjs(booking.startTime).format(this.DAYJS_DE);
    if (booking.startTimeParse) {
      emailTime = dayjs(booking.startTime, booking.startTimeParse).format(
        this.DAYJS_DE,
      );
    }

    // Booking duration
    let bookingDuration: string | null = formatMinutes(booking.totalDuration);
    const studioSettingService: StudioSettingsService = diManagerV2.get(
      DiToken.STUDIO_SETTING,
    );
    const studioSetting: StudioSetting | null =
      await studioSettingService.getStudioSetting(
        booking?.studio?.id,
        "hideServiceDuration",
      );
    if (studioSetting) {
      const val = JSON.parse(studioSetting.value);
      if (val) bookingDuration = null;
    }

    // Booking price
    const bookingPrice = `${booking.totalPrice} ${Constants.EURO_SYMBOL}`;

    // Booking edit deadline
    const editDeadline = await this.getStoreBookingEditDeadline(
      booking?.studio?.id,
    );

    // Content
    const content = this.renderTemplate(
      "new-booking",
      booking?.language || LANGUAGE.GERMAN,
      {
        customerName: booking.name,
        bookingTime: emailTime,
        bookingDuration: bookingDuration,
        employeeName: employeeName,
        bookingPrice: bookingPrice,
        services: booking?.services ?? [],
        bookingLink: `${process.env.CLIENT_URL}/booking/${booking.generatedBookingId}`,
        studio: booking?.studio,
        paymentType: "Vor ort",
        editDeadline: editDeadline,
      },
    );

    // Create .ics file
    const icsContent = await createICSBookingEvent(booking, "new");

    // Subject
    const subject = t(
      booking.language || LANGUAGE.GERMAN,
      "email.bookingConfirmationSubject",
      { studioName: booking?.studio?.name ?? "" },
    );

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: booking.email,
      subject: subject,
      html: content,
      attachments: [
        {
          filename: "duri-booking.ics",
          content: icsContent,
          contentType: "text/calendar",
        },
      ],
    };

    transporter.sendMail(mailOptions, (error: any, info: any) => {
      if (error) {
        console.log("Error:", error);
      } else {
        console.log(`Email sent to ${booking.email}:`, info.response);
      }
    });
  }

  async sendBookingConfirmationEmailOwner(booking: any) {
    try {
      const owner = await this.getStoreOwner(booking?.studio?.id);
      if (!owner?.email?.length || !owner?.emailVerified) return;

      const recipients = [owner?.email];
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const employee = await userService.getUserById(booking?.employeeId);

      // Check if noti pref is enabled
      const notificationPreferencesService = diManagerV2.get(
        SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
      );
      const selfNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          owner?.id,
          null,
          NotificationEventType.BOOKING_NEW,
          NotificationChannel.EMAIL,
        );
      const studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          owner?.id,
          booking?.studio?.id,
          NotificationEventType.BOOKING_NEW_OWNER,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) return;

      // Employee name
      let employeeName = await getEmployeeNameAlias(
        booking?.studio?.id,
        booking?.employee?.id,
      );
      if (!employeeName?.length) employeeName = booking?.employee?.name;
      if (!employeeName?.length) employeeName = "Unknown";

      // Time
      let emailTime = dayjs(booking.startTime).format(this.DAYJS_DE);
      if (booking.startTimeParse) {
        emailTime = dayjs(booking.startTime, booking.startTimeParse).format(
          this.DAYJS_DE,
        );
      }

      // Booking duration
      const bookingDuration = formatMinutes(booking.totalDuration);

      // Booking price
      const bookingPrice = `${booking.totalPrice} ${Constants.EURO_SYMBOL}`;

      // Content
      const content = this.renderTemplate(
        "new-booking-admin",
        owner?.language || LANGUAGE.GERMAN,
        {
          customerName: booking.name,
          bookingTime: emailTime,
          bookingDuration: bookingDuration,
          employeeName: employeeName,
          recipientName: owner?.name,
          bookingPrice: bookingPrice,
          services: booking?.services ?? [],
          bookingLink: `${process.env.CLIENT_URL}/booking/${booking.generatedBookingId}`,
          studio: booking?.studio,
          paymentType: "Vor ort",
        },
      );

      // Subject
      const subject = t(
        owner?.language || LANGUAGE.GERMAN,
        "email.bookingConfirmationAdminSubject",
      );

      if (recipients.length === 0) return;

      const mailOptions = {
        from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
        to: recipients,
        subject: subject,
        html: content,
      };

      transporter.sendMail(mailOptions, (error: any, info: any) => {
        if (error) {
          console.log("Error:", error);
        } else {
          console.log(`Email sent to ${booking.email}:`, info.response);
        }
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async sendBookingConfirmationEmailEmployee(booking: any) {
    try {
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const employee = await userService.getUserById(booking?.employeeId);
      const owner = await this.getStoreOwner(booking?.studio?.id);
      if (owner.id !== employee.id)
        this.sendBookingConfirmationEmailOwner(booking);
      if (employee?.emailVerified === false) return;

      // Check if noti pref is enabled
      const notificationPreferencesService = diManagerV2.get(
        SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
      );
      const selfNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          booking.employee?.id,
          null,
          NotificationEventType.BOOKING_NEW,
          NotificationChannel.EMAIL,
        );
      const studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          booking.employee?.id,
          booking?.studio?.id,
          NotificationEventType.BOOKING_NEW,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) return;

      // Employee name
      let employeeName = await getEmployeeNameAlias(
        booking?.studio?.id,
        booking?.employee?.id,
      );
      if (!employeeName?.length) employeeName = booking?.employee?.name;
      if (!employeeName?.length) employeeName = "Unknown";

      // Time
      let emailTime = dayjs(booking.startTime).format(this.DAYJS_DE);
      if (booking.startTimeParse) {
        emailTime = dayjs(booking.startTime, booking.startTimeParse).format(
          this.DAYJS_DE,
        );
      }

      // Booking duration
      const bookingDuration = formatMinutes(booking.totalDuration);

      // Booking price
      const bookingPrice = `${booking.totalPrice} ${Constants.EURO_SYMBOL}`;

      // Content
      const content = this.renderTemplate(
        "new-booking-admin",
        employee?.language || LANGUAGE.GERMAN,
        {
          customerName: booking.name,
          bookingTime: emailTime,
          bookingDuration: bookingDuration,
          recipientName: employeeName,
          employeeName: employeeName,
          bookingPrice: bookingPrice,
          services: booking?.services ?? [],
          bookingLink: `${process.env.CLIENT_URL}/booking/${booking.generatedBookingId}`,
          studio: booking?.studio,
          paymentType: "Vor ort",
        },
      );

      // Subject
      const subject = t(
        employee?.language || LANGUAGE.GERMAN,
        "email.bookingConfirmationAdminSubject",
      );

      const mailOptions = {
        from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
        to: [employee.email],
        subject: subject,
        html: content,
      };

      transporter.sendMail(mailOptions, (error: any, info: any) => {
        if (error) {
          console.log("Error:", error);
        } else {
          console.log(`Email sent to ${booking.email}:`, info.response);
        }
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async sendBookingCancellationEmail(booking: any) {
    if (!booking?.customerEmail) return; // No email to send to

    // Employee name
    let employeeName = await getEmployeeNameAlias(
      booking?.studio?.id,
      booking?.employee?.id,
    );
    if (!employeeName?.length) employeeName = booking?.employee?.name;
    if (!employeeName?.length) employeeName = "Unknown";

    // Time
    const timezonedTime = await getBookingTimeWithTimezone(
      booking.id,
      booking.studio.timezone,
    );
    let emailTime = dayjs(timezonedTime.startTime)
      .tz(booking.studio.timezone)
      .format(this.DAYJS_DE);

    // Content
    const content = this.renderTemplate(
      "booking-cancelled",
      booking.language || LANGUAGE.GERMAN,
      {
        customerName: booking?.customerName,
        bookingTime: emailTime,
        receiverName: employeeName,
        employeeName: employeeName,
        bookingLink: `${process.env.CLIENT_URL}/booking/${booking.id}`,
        studio: booking?.studio,
        paymentType: "Vor ort",
        bookingId: booking.id,
      },
    );

    // Recipient
    const recipient = booking.customerEmail;

    // Create .ics file
    let attachments = [];
    // Retrieve the sequelized booking
    const sqlBooking = await Booking.findByPk(booking.id, {
      raw: true,
    });

    const icsContent = await createICSBookingEvent(
      { ...sqlBooking, studio: booking?.studio },
      "cancel",
    );
    attachments.push({
      filename: "duri-booking.ics",
      content: icsContent,
      contentType: "text/calendar",
    });

    // Subject
    const subjectKey = "email.bookingCancellationSubject";
    const subject = t(booking.language || LANGUAGE.GERMAN, subjectKey);

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
      html: content,
      attachments: attachments,
    };

    transporter.sendMail(mailOptions, (error: any, info: any) => {
      if (error) {
        console.log("Error:", error);
      } else {
        console.log(`Email sent to ${booking.email}:`, info.response);
      }
    });
  }

  async sendBookingCancellationEmailEmployee(booking: any) {
    try {
      // Owner
      const studio = booking?.studio;
      const owner = await this.getStoreOwner(studio?.id);

      const preprocessResult = await this.preprocess(booking);
      if (!preprocessResult) {
        this.sendBookingCancellationEmailOwner(booking);
        return;
      }
      const { employee, emailTime, employeeName } = preprocessResult;
      if (owner?.id !== employee?.id)
        this.sendBookingCancellationEmailOwner(booking);

      if (!employee?.emailVerified) return;

      // Check if noti pref is enabled
      const notificationPreferencesService: NotificationPreferencesService =
        diManagerV2.get(SERVICE_TOKEN.NOTIFICATION_PREFERENCES);
      const selfNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          booking?.employeeId,
          null,
          NotificationEventType.BOOKING_CANCELLED,
          NotificationChannel.EMAIL,
        );
      const studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          booking?.employeeId,
          booking?.studio?.id,
          NotificationEventType.BOOKING_CANCELLED,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) return;

      // Content
      const content = this.renderTemplate(
        "booking-cancelled-admin",
        employee.language || LANGUAGE.GERMAN,
        {
          customerName: booking?.customerName,
          bookingTime: emailTime,
          receiverName: employeeName,
          employeeName: employeeName,
          bookingLink: `${process.env.CLIENT_URL}/booking/${booking.id}`,
          studio: booking?.studio,
          paymentType: "Vor ort",
          bookingId: booking.id,
        },
      );

      // Recipient
      const recipient = employee.email;

      // Subject
      const subjectKey = "email.bookingCancellationAdminSubject";
      const subject = t(employee.language || LANGUAGE.GERMAN, subjectKey);

      const mailOptions = {
        from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
        to: recipient,
        subject: subject,
        html: content,
      };

      transporter.sendMail(mailOptions, (error: any, info: any) => {
        if (error) {
          console.log("Error:", error);
        } else {
          console.log(`Email sent to ${booking.email}:`, info.response);
        }
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async sendBookingCancellationEmailOwner(booking: any) {
    try {
      const studio = booking?.studio;
      const owner = await this.getStoreOwner(studio?.id);
      if (owner?.email?.length === 0 || owner?.emailVerified === false) return;

      const preprocessResult = await this.preprocess(booking);
      if (!preprocessResult) return;
      const { emailTime, employeeName } = preprocessResult;

      // Check if noti pref is enabled when sending to owner
      const notificationPreferencesService: NotificationPreferencesService =
        diManagerV2.get(SERVICE_TOKEN.NOTIFICATION_PREFERENCES);
      const selfNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          owner?.id,
          null,
          NotificationEventType.BOOKING_CANCELLED,
          NotificationChannel.EMAIL,
        );
      const studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          owner?.id,
          booking?.studio?.id,
          NotificationEventType.BOOKING_CANCELLED_OWNER,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) return;

      // Content
      const content = this.renderTemplate(
        "booking-cancelled-admin",
        owner?.language || LANGUAGE.GERMAN,
        {
          customerName: booking?.customerName,
          bookingTime: emailTime,
          receiverName: owner?.name ?? "Unknown",
          employeeName: employeeName,
          bookingLink: `${process.env.CLIENT_URL}/booking/${booking.id}`,
          studio: booking?.studio,
          paymentType: "Vor ort",
          bookingId: booking.id,
        },
      );

      // Recipient
      const recipient = [owner?.email];

      // Subject
      const subjectKey = "email.bookingCancellationAdminSubject";
      const subject = t(owner?.language || LANGUAGE.GERMAN, subjectKey);

      const mailOptions = {
        from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
        to: recipient,
        subject: subject,
        html: content,
      };

      transporter.sendMail(mailOptions, (error: any, info: any) => {
        if (error) {
          console.log("Error:", error);
        } else {
          console.log(`Email sent to ${booking.email}:`, info.response);
        }
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async sendBookingRescheduleEmailOwner(data: any) {
    let { booking, oldTimeStr, oldEmployeeId, newEmployeeId } = data;
    const studio = booking?.studio;
    const owner = await this.getStoreOwner(studio?.id);
    if (owner?.email?.length === 0 || owner?.emailVerified === false) return;

    const userService = diManager.get(SERVICE_TOKEN.USER);
    const oldEmployee = await userService.getUserById(oldEmployeeId);
    const employeeChanged = oldEmployeeId !== newEmployeeId;

    // Check if noti pref is enabled when sending to owner
    const notificationPreferencesService = diManagerV2.get(
      SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
    );
    const selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
      owner?.id,
      null,
      NotificationEventType.BOOKING_RESCHEDULED,
      NotificationChannel.EMAIL,
    );
    const studioNotiEnabled =
      await notificationPreferencesService.isNotiEnabled(
        owner?.id,
        booking?.studio?.id,
        NotificationEventType.BOOKING_RESCHEDULED_OWNER,
        NotificationChannel.EMAIL,
      );
    if (!selfNotiEnabled || !studioNotiEnabled) return;

    // Subject
    const subjectKey = "email.bookingRescheduledAdminSubject";
    const subject = t(owner?.language || LANGUAGE.GERMAN, subjectKey);

    // Recipient
    const recipient = [owner?.email];

    // Old booking time
    let oldBookingTime: string | null = null;
    if (oldTimeStr) oldBookingTime = this.formatWallClock(oldTimeStr);

    // Time
    const timezonedTime = await getBookingTimeWithTimezone(
      booking.id,
      booking.studio.timezone,
    );
    let emailTime = dayjs(timezonedTime.startTime)
      .tz(booking.studio.timezone)
      .format(this.DAYJS_DE);

    // Old employee name
    let oldEmployeeName = null;
    if (employeeChanged) {
      oldEmployeeName = await getEmployeeNameAlias(
        booking?.studio?.id,
        oldEmployeeId,
      );
      if (!oldEmployeeName?.length) oldEmployeeName = oldEmployee?.name;
      if (!oldEmployeeName?.length) oldEmployeeName = "Unknown";
    }

    // Employee name
    let employeeName = await getEmployeeNameAlias(
      booking?.studio?.id,
      booking?.employee?.id,
    );
    if (!employeeName?.length) employeeName = booking?.employee?.name;
    if (!employeeName?.length) employeeName = "Unknown";

    // Booking price
    const bookingPrice = `${booking.totalPrice} ${Constants.EURO_SYMBOL}`;

    // Content
    const content = this.renderTemplate(
      "booking-rescheduled-admin",
      owner?.language || LANGUAGE.GERMAN,
      {
        customerName: booking?.customerName,
        oldBookingTime: oldBookingTime,
        bookingTime: emailTime,
        bookingDuration: formatMinutes(booking.bookingDurationInMinutes),
        bookingPrice: bookingPrice,
        oldEmployeeName: oldEmployeeName,
        employeeName: employeeName,
        bookingLink: `${process.env.CLIENT_URL}/booking/${booking.id}`,
        studio: booking?.studio,
        paymentType: "Vor ort",
        bookingId: booking?.id,
      },
    );

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
      html: content,
    };

    transporter.sendMail(mailOptions, (error: any, info: any) => {
      if (error) {
        console.log("Error:", error);
      } else {
        console.log(`Email sent to ${booking.email}:`, info.response);
      }
    });
  }

  async sendBookingRescheduleEmail(data: any, admin: boolean = false) {
    let { booking, oldTimeStr, oldEmployeeId, newEmployeeId } = data;
    if (!booking?.customerEmail?.length && !admin) return; // No email to send to
    const studio = booking?.studio;
    const userService = diManager.get(SERVICE_TOKEN.USER);
    const oldEmployee = await userService.getUserById(oldEmployeeId);
    const employee = await userService.getUserById(newEmployeeId);
    const employeeChanged = oldEmployeeId !== newEmployeeId;

    // If sending to admin and both employees are not verified then skip
    if (admin && !employee?.emailVerified && !oldEmployee?.emailVerified)
      return;

    // Check if noti pref is enabled when sending to admin(s)
    let newEmployeeNoti = true;
    let oldEmployeeNoti = true;
    if (admin) {
      const notificationPreferencesService = diManagerV2.get(
        SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
      );
      let selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
        newEmployeeId,
        null,
        NotificationEventType.BOOKING_RESCHEDULED,
        NotificationChannel.EMAIL,
      );
      let studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          newEmployeeId,
          booking?.studio?.id,
          NotificationEventType.BOOKING_RESCHEDULED,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) newEmployeeNoti = false;

      if (employeeChanged) {
        selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
          oldEmployeeId,
          null,
          NotificationEventType.BOOKING_RESCHEDULED,
          NotificationChannel.EMAIL,
        );
        studioNotiEnabled = await notificationPreferencesService.isNotiEnabled(
          oldEmployeeId,
          booking?.studio?.id,
          NotificationEventType.BOOKING_RESCHEDULED,
          NotificationChannel.EMAIL,
        );
        if (!selfNotiEnabled || !studioNotiEnabled) oldEmployeeNoti = false;
      }

      if (newEmployeeNoti === false && oldEmployeeNoti === false) return;
    }

    // Subject
    const subjectKey = admin
      ? "email.bookingRescheduledAdminSubject"
      : "email.bookingRescheduledSubject";
    const subject = t(booking.language || LANGUAGE.GERMAN, subjectKey);

    // Recipient
    const recipient = [];
    if (admin) {
      if (employee?.emailVerified && newEmployeeNoti)
        recipient.push(employee.email);
      if (
        oldEmployee?.id !== employee.id &&
        oldEmployee?.emailVerified &&
        oldEmployeeNoti
      )
        recipient.push(oldEmployee.email);
    } else recipient.push(booking.customerEmail);

    // Old booking time
    let oldBookingTime: string | null = null;
    if (oldTimeStr) oldBookingTime = this.formatWallClock(oldTimeStr);

    // Time
    const timezonedTime = await getBookingTimeWithTimezone(
      booking.id,
      booking.studio.timezone,
    );
    let emailTime = dayjs(timezonedTime.startTime)
      .tz(booking.studio.timezone)
      .format(this.DAYJS_DE);

    // Old employee name
    let oldEmployeeName = null;
    if (employeeChanged) {
      oldEmployeeName = await getEmployeeNameAlias(
        booking?.studio?.id,
        oldEmployeeId,
      );
      if (!oldEmployeeName?.length) oldEmployeeName = oldEmployee?.name;
      if (!oldEmployeeName?.length) oldEmployeeName = "Unknown";
    }

    // Employee name
    let employeeName = await getEmployeeNameAlias(
      booking?.studio?.id,
      booking?.employee?.id,
    );
    if (!employeeName?.length) employeeName = booking?.employee?.name;
    if (!employeeName?.length) employeeName = "Unknown";

    // Booking price
    const bookingPrice = `${booking.totalPrice} ${Constants.EURO_SYMBOL}`;

    // Booking duration
    let bookingDuration: string | null = formatMinutes(
      booking.bookingDurationInMinutes,
    );
    const studioSettingService: StudioSettingsService = diManagerV2.get(
      DiToken.STUDIO_SETTING,
    );
    const studioSetting: StudioSetting | null =
      await studioSettingService.getStudioSetting(
        booking?.studio?.id,
        "hideServiceDuration",
      );
    if (studioSetting) {
      const val = JSON.parse(studioSetting.value);
      if (val) bookingDuration = null;
    }

    // Create .ics file
    let attachments = [];
    if (!admin) {
      // Retrieve the sequelized booking
      const sqlBooking = await (Booking as any)?.findByPk(booking.id, {
        raw: true,
      });

      const icsContent = await createICSBookingEvent(
        { ...sqlBooking, studio: booking?.studio },
        "new",
      );
      attachments.push({
        filename: "duri-booking.ics",
        content: icsContent,
        contentType: "text/calendar",
      });
    }

    // Booking edit deadline
    const editDeadline = await this.getStoreBookingEditDeadline(
      booking?.studio?.id,
    );

    // Content
    const content = this.renderTemplate(
      admin ? "booking-rescheduled-admin" : "booking-rescheduled",
      booking.language || LANGUAGE.GERMAN,
      {
        customerName: booking?.customerName,
        oldBookingTime: oldBookingTime,
        bookingTime: emailTime,
        bookingDuration: bookingDuration,
        bookingPrice: bookingPrice,
        oldEmployeeName: oldEmployeeName,
        employeeName: employeeName,
        bookingLink: `${process.env.CLIENT_URL}/booking/${booking.id}`,
        studio: booking?.studio,
        paymentType: "Vor ort",
        bookingId: booking?.id,
        editDeadline: editDeadline,
      },
    );

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
      html: content,
      attachments: attachments,
    };

    transporter.sendMail(mailOptions, (error: any, info: any) => {
      if (error) {
        console.log("Error:", error);
      } else {
        console.log(`Email sent to ${booking.email}:`, info.response);
      }
    });
  }

  async sendBookingRescheduleEmailEmployee(data: any) {
    try {
      let { booking, oldTimeStr, oldEmployeeId, newEmployeeId } = data;

      const studio = booking?.studio;
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const oldEmployee = await userService.getUserById(oldEmployeeId);
      const employee = await userService.getUserById(newEmployeeId);
      const employeeChanged = oldEmployeeId !== newEmployeeId;

      const owner = await this.getStoreOwner(studio?.id);
      if (owner.id !== employee.id && owner.id !== oldEmployee?.id)
        this.sendBookingRescheduleEmailOwner(data);

      // If sending to admin and both employees are not verified then skip
      if (!employee?.emailVerified && !oldEmployee?.emailVerified) return;

      const preprocessResult = await this.preprocess(booking);
      const { emailTime, employeeName } = preprocessResult;

      // Check if noti pref is enabled
      let newEmployeeNoti = true;
      let oldEmployeeNoti = true;
      const notificationPreferencesService = diManagerV2.get(
        SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
      );
      let selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
        newEmployeeId,
        null,
        NotificationEventType.BOOKING_RESCHEDULED,
        NotificationChannel.EMAIL,
      );
      let studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          newEmployeeId,
          booking?.studio?.id,
          NotificationEventType.BOOKING_RESCHEDULED,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) newEmployeeNoti = false;

      if (employeeChanged) {
        selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
          oldEmployeeId,
          null,
          NotificationEventType.BOOKING_RESCHEDULED,
          NotificationChannel.EMAIL,
        );
        studioNotiEnabled = await notificationPreferencesService.isNotiEnabled(
          oldEmployeeId,
          booking?.studio?.id,
          NotificationEventType.BOOKING_RESCHEDULED,
          NotificationChannel.EMAIL,
        );
        if (!selfNotiEnabled || !studioNotiEnabled) oldEmployeeNoti = false;
      }

      if (newEmployeeNoti === false && oldEmployeeNoti === false) return;

      // Subject
      const subjectKey = "email.bookingRescheduledAdminSubject";
      const subject = t(employee?.language || LANGUAGE.GERMAN, subjectKey);

      // Recipient
      const recipient = [];
      if (employee?.emailVerified && newEmployeeNoti)
        recipient.push(employee.email);
      if (
        oldEmployee?.id !== employee.id &&
        oldEmployee?.emailVerified &&
        oldEmployeeNoti
      )
        recipient.push(oldEmployee.email);

      // Old booking time
      let oldBookingTime: string | null = null;
      if (oldTimeStr) oldBookingTime = this.formatWallClock(oldTimeStr);

      // Old employee name
      let oldEmployeeName = null;
      if (employeeChanged) {
        oldEmployeeName = await getEmployeeNameAlias(
          booking?.studio?.id,
          oldEmployeeId,
        );
        if (!oldEmployeeName?.length) oldEmployeeName = oldEmployee?.name;
        if (!oldEmployeeName?.length) oldEmployeeName = "Unknown";
      }

      // Booking price
      const bookingPrice = `${booking.totalPrice} ${Constants.EURO_SYMBOL}`;

      // Content
      const content = this.renderTemplate(
        "booking-rescheduled-admin",
        employee?.language || LANGUAGE.GERMAN,
        {
          customerName: booking?.customerName,
          oldBookingTime: oldBookingTime,
          bookingTime: emailTime,
          bookingDuration: formatMinutes(booking.bookingDurationInMinutes),
          bookingPrice: bookingPrice,
          oldEmployeeName: oldEmployeeName,
          employeeName: employeeName,
          bookingLink: `${process.env.CLIENT_URL}/booking/${booking.id}`,
          studio: booking?.studio,
          paymentType: "Vor ort",
          bookingId: booking?.id,
        },
      );

      const mailOptions = {
        from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
        to: recipient,
        subject: subject,
        html: content,
      };

      transporter.sendMail(mailOptions, (error: any, info: any) => {
        if (error) {
          console.log("Error:", error);
        } else {
          console.log(`Email sent to ${booking.email}:`, info.response);
        }
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async sendBookingEmployeeChangedEmail(data: any, admin: boolean = false) {
    let { studio, oldEmployeeName, newEmployeeName } = data;
    if (!data?.customerEmail?.length && !admin) return; // No email to send to

    const userService = diManager.get(SERVICE_TOKEN.USER);
    const employee = await userService.getUserById(data.employeeId);
    const oldEmployee = await userService.getUserById(data.oldEmployeeId);
    const employeeChanged = data.employeeId !== data.oldEmployeeId;

    // If sending to admin and both employees are not verified then skip
    if (admin && !employee?.emailVerified && !oldEmployee?.emailVerified)
      return;

    // Check if noti pref is enabled when sending to admin(s)
    let newEmployeeNoti = true;
    let oldEmployeeNoti = true;
    if (admin) {
      const notificationPreferencesService = diManagerV2.get(
        SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
      );
      let selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
        data?.employeeId,
        null,
        NotificationEventType.BOOKING_CHANGED,
        NotificationChannel.EMAIL,
      );
      let studioNotiEnabled =
        await notificationPreferencesService.isNotiEnabled(
          data?.employeeId,
          data?.studio?.id,
          NotificationEventType.BOOKING_CHANGED,
          NotificationChannel.EMAIL,
        );
      if (!selfNotiEnabled || !studioNotiEnabled) newEmployeeNoti = false;

      if (employeeChanged) {
        selfNotiEnabled = await notificationPreferencesService.isNotiEnabled(
          data?.oldEmployeeId,
          null,
          NotificationEventType.BOOKING_CHANGED,
          NotificationChannel.EMAIL,
        );
        studioNotiEnabled = await notificationPreferencesService.isNotiEnabled(
          data?.oldEmployeeId,
          data?.studio?.id,
          NotificationEventType.BOOKING_CHANGED,
          NotificationChannel.EMAIL,
        );
        if (!selfNotiEnabled || !studioNotiEnabled) oldEmployeeNoti = false;
      }

      if (newEmployeeNoti === false && oldEmployeeNoti === false) return;
    }

    // Time
    const timezonedTime = await getBookingTimeWithTimezone(
      data.id,
      data.studio.timezone,
    );
    let emailTime = dayjs(timezonedTime.startTime)
      .tz(data.studio.timezone)
      .format(this.DAYJS_DE);

    // Recipient
    const recipient = [];
    if (admin) {
      if (employee?.emailVerified && newEmployeeNoti)
        recipient.push(employee.email);
      if (employeeChanged && oldEmployee?.emailVerified && oldEmployeeNoti)
        recipient.push(oldEmployee.email);
    } else {
      recipient.push(data.customerEmail);
    }

    // Subject
    const subjectKey = admin
      ? "email.bookingEmployeeChangedAdminSubject"
      : "email.bookingEmployeeChangedSubject";
    const subject = t(data.language || LANGUAGE.GERMAN, subjectKey);

    // Booking edit deadline
    const editDeadline = await this.getStoreBookingEditDeadline(
      data?.studio?.id,
    );

    // Content
    const content = this.renderTemplate(
      admin ? "booking-employee-changed-admin" : "booking-employee-changed",
      data.language || LANGUAGE.GERMAN,
      {
        customerName: data.customerName,
        oldTeamMemberName: oldEmployeeName,
        newTeamMemberName: newEmployeeName,
        bookingLink: `${process.env.CLIENT_URL}/booking/${data.id}`,
        studio,
        bookingTime: emailTime,
        bookingId: data?.id,
        editDeadline,
      },
    );

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
      html: content,
    };

    transporter.sendMail(mailOptions, (error: any, info: any) => {
      if (error) {
        console.log("Error:", error);
      } else {
        console.log(`Email sent to ${data.email}:`, info.response);
      }
    });
  }

  async sendResetRandomPasswordEmail(
    recipient: string[],
    password: string,
    language: string = LANGUAGE.GERMAN,
  ) {
    const content = this.renderTemplate(
      "reset-random-password",
      language || LANGUAGE.GERMAN,
      {
        url: `${process.env.CLIENT_URL}/user-profile/change-password`,
        password,
      },
    );
    const subject = t(language || LANGUAGE.GERMAN, "email.ResetRandomPassword");

    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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

  async sendResetPasswordEmail(
    recipient: string[],
    url: string,
    language: string = LANGUAGE.GERMAN,
  ) {
    const content = this.renderTemplate(
      "forget-password",
      language || LANGUAGE.GERMAN,
      {
        url,
      },
    );
    const subject = t(
      language || LANGUAGE.GERMAN,
      "email.ForgetPasswordSubject",
    );
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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
  async sendEmailVerificationEmail(
    recipient: string[],
    url: string,
    name: string,
    language: string = LANGUAGE.GERMAN,
  ) {
    const content = this.renderTemplate(
      "verify-email",
      language || LANGUAGE.GERMAN,
      { url, name },
    );
    const subject = t(language || LANGUAGE.GERMAN, "email.VerifyEmailSubject");
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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

  async sendEmailVerifiedEmail(
    recipient: string[],
    name: string,
    language: string = LANGUAGE.GERMAN,
  ) {
    const content = this.renderTemplate(
      "email-verified",
      language || LANGUAGE.GERMAN,
      { name: name ?? "" },
    );

    const subject = t(
      language || LANGUAGE.GERMAN,
      "email.EmailVerifiedSubject",
    );
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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
  async sendStudioMemberInvitationEmail(
    recipient: string[],
    inviter: string,
    studioName: string,
    inviteUrl: string,
    language: string = LANGUAGE.GERMAN,
  ) {
    const content = this.renderTemplate(
      "store-invitation",
      language || LANGUAGE.GERMAN,
      {
        inviter,
        storeName: studioName,
        inviteUrl,
      },
    );
    const subject = t(
      language || LANGUAGE.GERMAN,
      "email.storeInvitationSubject",
      { studioName },
    );
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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
  async sendStudioMemberInvitationAcceptanceEmail(
    recipient: string[],
    inviterName: string,
    inviteeName: string,
    studioName: string,
    sendTo: "invitor" | "invitee" = "invitor",
    language: string = LANGUAGE.GERMAN,
  ) {
    const templateName =
      sendTo === "invitor"
        ? "member-accepted-invitor"
        : "member-accepted-invitee";

    const content = this.renderTemplate(
      templateName,
      language || LANGUAGE.GERMAN,
      {
        invitor: inviterName,
        invitee: inviteeName,
        studioName: studioName,
      },
    );
    const subject = t(
      language || LANGUAGE.GERMAN,
      "email.memberAcceptedSubject",
      {
        inviteeName,
        studioName,
      },
    );
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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
  async sendStudioMemberInvitationDeclineEmail(
    recipient: string[],
    inviterName: string,
    inviteeName: string,
    studioName: string,
    language: string = LANGUAGE.GERMAN,
  ) {
    const content = this.renderTemplate(
      "member-declined",
      language || LANGUAGE.GERMAN,
      {
        inviterName,
        inviteeName,
        studioName,
      },
    );
    const subject = t(
      language || LANGUAGE.GERMAN,
      "email.memberDeclinedSubject",
      {
        inviteeName,
        studioName,
      },
    );
    const mailOptions = {
      from: `"${process.env.GMAIL_NAME}" <${process.env.GMAIL_EMAIL}>`,
      to: recipient,
      subject: subject,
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

  async getStoreOwner(storeId: string) {
    try {
      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
      return await studioEmployeeService.getOwnerOfStore(storeId);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getStoreOwnerEmail(storeId: string) {
    try {
      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
      return await studioEmployeeService.getOwnerEmail(storeId);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  private async preprocess(booking: any) {
    try {
      // Employee
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const employee = await userService.getUserById(booking?.employeeId);

      // Time
      const timezonedTime = await getBookingTimeWithTimezone(
        booking.id,
        booking.studio.timezone,
      );
      let emailTime = dayjs(timezonedTime.startTime)
        .tz(booking.studio.timezone)
        .format(this.DAYJS_DE);

      // Employee name
      let employeeName = await getEmployeeNameAlias(
        booking?.studio?.id,
        booking?.employee?.id,
      );
      if (!employeeName?.length) employeeName = booking?.employee?.name;
      if (!employeeName?.length) employeeName = "Unknown";

      return {
        employee,
        timezonedTime,
        emailTime,
        employeeName,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  private async getStoreBookingEditDeadline(storeId: string) {
    try {
      const settings = await StudioSetting.findAll({
        where: {
          studioId: storeId,
        },
        raw: true,
      });

      let cancellationBefore = 6 * 60; // 6 hours
      const cancellationBeforePolicy = settings.find(
        (s) => s.key === "cancellationBefore",
      );
      if (cancellationBeforePolicy) {
        cancellationBefore = Number.parseInt(cancellationBeforePolicy.value);
      }

      return formatMinutes(cancellationBefore);
    } catch {
      return null;
    }
  }
}
