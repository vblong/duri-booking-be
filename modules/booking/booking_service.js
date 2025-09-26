import { col, fn, Op, where } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import {
  Booking,
  BookingService,
  BookingType,
  Studio,
  User,
} from "../../db/model_registry.js";
import {
  date2DBString,
  DBString2Date,
  germanString2Date,
} from "../../helper/date_helper.js";
import { endpointBadRequest } from "../../helper/endpoint_helper.js";
import {
  isArrayEmptyError,
  isArrayError,
  isBooleanError,
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import {
  sendBookingCancel,
  sendBookingCancelToAdmin,
  sendBookingConfirmationEmail,
  sendBookingConfirmationEmailAdmin,
  sendBookingEditConfirmation,
  sendBookingEditConfirmationAdmin,
} from "../../helper/mailSender.js";
import { insertBookingService } from "../booking-service/booking_service_service.js";
import { getBookingTypeById } from "../booking-type/booking-type.service.js";
import {
  getServiceExtraListByIds,
  getServiceExtrasTotalPriceAndDuration,
} from "../service-extra/service_extra.service.js";
import {
  getServiceListByIds,
  getServicesTotalPriceAndDuration,
} from "../service/service_service.js";
import { getUserById } from "../user/user_service.js";

// ADMIN
export async function create(input, adminOverride) {
  try {
    const {
      name,
      email,
      phone,
      notes,
      bookingTime,
      bookingEndTime,
      customerId,
      serviceIds,
      employeeId,
      bookingTypeId,
      sendEmail,
      createdBy,
    } = input;
    const bookingType = await getBookingTypeById(bookingTypeId);
    const flexibleTime = bookingType?.flexibleTime;
    const internal = bookingType?.internal;

    // Input validation
    let error =
      isStringError(bookingTime, "bookingTime") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(bookingTypeId, "bookingTypeId");

    if (!error) {
      if (flexibleTime) error = isStringError(bookingEndTime, "bookingEndTime");
      else error = isArrayError(serviceIds, "serviceIds");

      if (internal) error = isStringError(bookingEndTime, "bookingEndTime");
    }

    if (error) return Promise.reject(new Error(error));

    // Validate that bookingEndTime is larger than bookingTime if bookingEndTime is provided
    const startTime = germanString2Date(bookingTime);
    if (bookingEndTime) {
      const endTime = germanString2Date(bookingEndTime);
      if (endTime <= startTime) {
        return Promise.reject(
          new Error("bookingEndTime must be larger than bookingTime")
        );
      }
    }

    const employee = await getUserById(employeeId);
    if (!employee) {
      return endpointBadRequest(res, "Can't find employee");
    }

    const { totalPrice, totalDuration } =
      await getServicesTotalPriceAndDuration(serviceIds);
    // Compute total duration

    let endTime = germanString2Date(bookingTime);
    if (flexibleTime) {
      endTime = germanString2Date(bookingEndTime);
    } else {
      endTime.setMinutes(startTime.getMinutes() + totalDuration);
    }

    // Recalculate totalDuration if serviceIds is empty but endTime is provided
    let finalTotalDuration = totalDuration;
    if ((!serviceIds || serviceIds.length === 0) && bookingEndTime) {
      const timeDifferenceMs = endTime.getTime() - startTime.getTime();
      finalTotalDuration = Math.round(timeDifferenceMs / (1000 * 60)); // Convert to minutes
    }
    const generatedBookingId = uuidv4();

    if (!adminOverride) {
      // todo check conflict
    }

    await Booking.create({
      id: generatedBookingId,
      customerId: customerId,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      customerNotes: notes,
      bookingTime: date2DBString(startTime),
      bookingEndTime: date2DBString(endTime),
      bookingDurationInMinutes: finalTotalDuration,
      bookingTotalPrice: totalPrice,
      paymentType: "Vor Ort",
      paymentStatus: "pending",
      employeeId: employeeId,
      bookingTypeId: bookingTypeId,
      createdBy: createdBy,
    });

    await insertBookingService(generatedBookingId, serviceIds);

    if (sendEmail) {
      const emailBookingObj = {
        generatedBookingId,
        name,
        email,
        phone,
        notes,
        startTime,
        endTime,
        totalDuration: finalTotalDuration,
        totalPrice,
        customerId,
        employeeId,
      };
      sendBookingConfirmationEmail(
        email,
        "Thank you for your booking!",
        emailBookingObj
      );
      sendBookingConfirmationEmailAdmin(
        [
          employee?.email,
          process.env.DURI_MANAGER_EMAIL,
          process.env.DURI_ADMIN_EMAIL,
        ],
        "Có lịch hẹn mới!",
        emailBookingObj
      );
    }
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

// CLIENT
export async function createBooking(input) {
  try {
    let {
      name,
      email,
      phone,
      notes,
      bookingTime,
      customerId,
      serviceIds,
      employeeId,
      bookingTypeId,
    } = input;

    let error =
      isStringError(name, "name") ||
      isStringError(email, "email") ||
      isStringError(phone, "phone") ||
      isStringError(bookingTime, "bookingTime") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(bookingTypeId, "bookingTypeId") ||
      isArrayError(serviceIds, "serviceIds") ||
      isArrayEmptyError(serviceIds, "serviceIds");

    if (error) return Promise.reject(new Error(error));

    const bookingType = await getBookingTypeById(bookingTypeId);
    if (bookingType.flexibleTime || bookingType.internal)
      return Promise.reject(new Error("Bad bookingType"));

    const studioId = bookingType.studioId;
    let studio = await Studio.findByPk(studioId);
    if (!studio) return Promise.reject(new Error("Studio not found"));
    studio = studio.get({ plain: true });

    const bookingTimeParts = bookingTime.split(" ");
    if (bookingTimeParts.length !== 2)
      return Promise.reject(new Error("Bad booking time format"));
    const bookingWeekDate = getISOWeekDate(bookingTimeParts[0]);
    const storeOpeningTime = new Date(bookingTimeParts[0]);
    storeOpeningTime.setHours(
      parseInt(studio[`${bookingWeekDate.isoDayTxt}OpeningTime`]?.slice(0, 2))
    );
    const storeClosingTime = new Date(bookingTimeParts[0]);
    storeClosingTime.setHours(
      parseInt(studio[`${bookingWeekDate.isoDayTxt}ClosingTime`]?.slice(0, 2))
    );

    serviceIds = [...new Set(serviceIds)];
    const employee = await getUserById(employeeId);
    if (!employee) return Promise.reject(new Error("Employee not found"));
    const servicesData = await getServicesTotalPriceAndDuration(serviceIds);
    const serviceExtrasData = await getServiceExtrasTotalPriceAndDuration(
      serviceIds
    );
    const totalPrice = servicesData.totalPrice + serviceExtrasData.totalPrice;
    const totalDuration =
      servicesData.totalDuration + serviceExtrasData.totalDuration;
    const startTime = DBString2Date(bookingTime);
    const endTime = DBString2Date(bookingTime);
    endTime.setUTCMinutes(endTime.getUTCMinutes() + totalDuration);
    if (startTime < storeOpeningTime || endTime > storeClosingTime)
      return Promise.reject(new Error("Outside business hours"));

    const bookingTimeConflicted = await isBookingTimeConflict(
      bookingTime,
      totalDuration
    );
    if (bookingTimeConflicted)
      return Promise.reject(new Error("Booking time conflicted"));

    /////////////////////////////////
    //////// DONE VALIDATION ////////
    ////// START CREATE BOOKING /////
    /////////////////////////////////
    const generatedBookingId = uuidv4();
    const booking = await Booking.create({
      id: generatedBookingId,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      customerNotes: notes,
      bookingTime: startTime,
      bookingEndTime: endTime,
      bookingDurationInMinutes: totalDuration,
      bookingTotalPrice: totalPrice,
      customerId: customerId,
      paymentType: "Vor Ort",
      paymentStatus: "pending",
      employeeId: employeeId,
      bookingTypeId: bookingTypeId,
    });

    await Promise.all(
      serviceIds.map((serviceId) =>
        BookingService.create({
          id: uuidv4(),
          bookingId: generatedBookingId,
          serviceId: serviceId,
        })
      )
    );

    /**
     * Sending emails
     */
    let serviceLists = await getServiceListByIds(serviceIds);
    serviceLists = serviceLists.map((s) => s.get({ plain: true }));
    let serviceExtraLists = await getServiceExtraListByIds(serviceIds);
    serviceExtraLists = serviceExtraLists.map((se) => se.get({ plain: true }));
    let hierachyServiceList = serviceLists.map((s) => ({
      ...s,
      serviceExtras: serviceExtraLists.filter((se) => se.serviceId === s.id),
    }));
    const emailBookingObj = {
      generatedBookingId,
      name,
      email,
      phone,
      notes,
      startTime,
      endTime,
      services: hierachyServiceList,
      totalDuration,
      totalPrice,
      customerId,
      employeeId,
    };
    sendBookingConfirmationEmail(
      email,
      "Thank you for your booking!",
      emailBookingObj
    );
    sendBookingConfirmationEmailAdmin(
      [
        employee.email,
        process.env.DURI_MANAGER_EMAIL,
        process.env.DURI_ADMIN_EMAIL,
      ],
      "Có lịch hẹn mới!",
      emailBookingObj
    );
    return Promise.resolve(booking);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

/**
 *
 * @param {*} bookingTime : example "2025-07-20 15:40"
 * @param {*} totalDurationInMinutes: example 90
 * @returns true | false
 */
export async function isBookingTimeConflict(
  bookingTime,
  totalDurationInMinutes
) {
  try {
    const bookingTimeDate = DBString2Date(bookingTime);
    const bookingEndTimeDate = DBString2Date(bookingTime);
    bookingEndTimeDate.setUTCMinutes(
      bookingEndTimeDate.getUTCMinutes() + totalDurationInMinutes
    );
    const existingBookings = await Booking.findAll({
      attributes: ["bookingTime", "bookingDurationInMinutes"],
      where: {
        [Op.and]: [
          where(
            fn("DATE", col("bookingTime")),
            bookingTimeDate.toISOString().split("T")[0]
          ),
          { status: "open" },
        ],
      },
    });

    const conflicted = await isConflicting(
      bookingTimeDate,
      totalDurationInMinutes,
      existingBookings
    );

    return Promise.resolve(conflicted);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

function isConflicting(givenStart, givenDuration, existingBookings) {
  const givenEnd = new Date(givenStart.getTime() + givenDuration * 60_000); // convert minutes to ms

  return existingBookings.some((booking) => {
    const existingStart = new Date(booking.bookingTime);
    const existingEnd = new Date(
      existingStart.getTime() + booking.bookingDurationInMinutes * 60_000
    );

    // Check for overlap
    return givenStart < existingEnd && existingStart < givenEnd;
  });
}

export async function cancelBooking(id, sendEmailNotification) {
  try {
    let booking = await Booking.findByPk(id);
    if (!booking) return Promise.reject(new Error("Not found"));

    if (booking.status === "cancel")
      return Promise.reject(new Error("Already cancelled"));

    const bookingType = await BookingType.findByPk(booking.bookingTypeId);
    if (!bookingType)
      return Promise.reject(new Error("Can't find booking type"));

    const employee = await User.findByPk(booking.employeeId);
    if (!employee) return Promise.reject(new Error("Can't find employee"));

    booking.status = "cancel";
    await booking.save();

    booking = {
      ...booking.get({ plain: true }),
      employee: employee,
    };
    if (!booking.internal && sendEmailNotification) {
      sendBookingCancelToAdmin(
        [
          process.env.DURI_ADMIN_EMAIL,
          process.env.DURI_MANAGER_EMAIL,
          employee.email,
        ],
        "Booking cancelled",
        booking
      );
      if (booking.customerEmail) {
        sendBookingCancel(
          [booking.customerEmail],
          "Booking cancelled",
          booking
        );
      }
    }
    return Promise.resolve(booking);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function bookingEditAdmin(input) {
  try {
    const error =
      isStringError(input.bookingTime, "bookingTime") ||
      isPositiveNumberError(
        input.bookingDurationInMinutes,
        "bookingDurationInMinutes"
      ) ||
      isBooleanError(input.sendNotification, "sendNotification");
    if (error) return Promise.reject(new Error(error));
    const booking = await Booking.findByPk(input.id);
    const formatMySQLDate = (mysqlDate) => {
      const date = new Date(mysqlDate); // Sequelize gives '2025-09-03T08:15:00.000Z'

      const pad = (n) => n.toString().padStart(2, "0");

      const year = date.getFullYear();
      const month = pad(date.getMonth() + 1);
      const day = pad(date.getDate());
      const hours = pad(date.getHours()); // <-- local time
      const minutes = pad(date.getMinutes());

      return `${year}-${month}-${day} ${hours}:${minutes}`;
    };
    const oldBookingTime = formatMySQLDate(booking.bookingTime);

    if (!booking) return Promise.reject(new Error("Not found"));

    const employee = await User.findByPk(booking.employeeId);
    const bookingTime = input.bookingTime;
    const customerNotes = input.customerNotes ?? "";
    // Validate that bookingEndTime is larger than bookingTime if bookingEndTime is provided
    const startTime = germanString2Date(bookingTime);
    let endTime = germanString2Date(bookingTime);
    endTime.setMinutes(
      startTime.getMinutes() + booking.bookingDurationInMinutes
    );

    booking.bookingTime = date2DBString(startTime);
    booking.bookingEndTime = date2DBString(endTime);
    booking.customerNotes = customerNotes;
    const updatedBooking = await booking.save();

    if (input.sendNotification) {
      const bookingNotiObj = {
        ...booking.get({ plain: true }),
        totalPrice: "",
        bookingTime: oldBookingTime,
        employee: employee.get({ plain: true }),
      };
      if (booking?.customerEmail)
        sendBookingEditConfirmation(
          [booking.customerEmail],
          "Booking rescheduled",
          bookingNotiObj,
          startTime.toISOString()
        );
      sendBookingEditConfirmationAdmin(
        [
          process.env.DURI_ADMIN_EMAIL,
          process.env.DURI_MANAGER_EMAIL,
          employee.email,
        ],
        "Booking rescheduled",
        bookingNotiObj,
        startTime.toISOString()
      );
    }
    return Promise.resolve(updatedBooking);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getAvailableTimeslots(
  excludeBookingIds,
  dateStr,
  totalDuration,
  studioId
) {
  console.log("Getting available timeslots for");
  console.log("excludeBookingIds", excludeBookingIds);
  console.log("dateStr", dateStr);
  console.log("totalDuration", totalDuration);
  console.log("studioId", studioId);
  try {
    let studio = await Studio.findByPk(studioId);
    if (!studio) return Promise.reject(new Error("Studio not found"));
    studio = studio.get({ plain: true });

    let bookings = await Booking.findAll({
      attributes: ["bookingTime", "bookingEndTime", "bookingDurationInMinutes"],
      where: {
        [Op.and]: [
          where(
            fn("DATE", col("bookingTime")),
            new Date(dateStr).toISOString().split("T")[0]
          ),
          { status: "open" },
          {
            id: {
              [Op.notIn]: excludeBookingIds,
            },
          },
        ],
      },
    });
    bookings = bookings
      .map((e) => e.get({ plain: true }))
      .sort((a, b) => a.bookingTime.getTime() - b.bookingTime.getTime());
    console.log("Existing bookings retrieved", bookings);
    const interval = 15;
    const onlyDate = new Date(dateStr).toISOString().split("T")[0];
    const weekDate = getISOWeekDate(dateStr);
    const OPENING_HOUR = parseInt(
      studio[`${weekDate.isoDayTxt}OpeningTime`]?.slice(0, 2)
    );
    const CLOSING_HOUR = parseInt(
      studio[`${weekDate.isoDayTxt}ClosingTime`]?.slice(0, 2)
    );
    if (OPENING_HOUR === 0 && CLOSING_HOUR === 0) {
      return Promise.resolve([]);
    }

    const storeOpeningTime = new Date(onlyDate);
    storeOpeningTime.setUTCHours(OPENING_HOUR);
    const storeClosingTime = new Date(onlyDate);
    storeClosingTime.setUTCHours(CLOSING_HOUR);
    const results = [];

    const now = new Date();
    let startTime = new Date(`${onlyDate}T00:00:00.000Z`);
    let bookingIdx = 0;
    startTime.setUTCHours(OPENING_HOUR);
    console.log(startTime);
    while (true) {
      const endTime = new Date(startTime);
      endTime.setUTCMinutes(endTime.getUTCMinutes() + totalDuration);
      console.log("==== ENDTIME = ", endTime);
      if (endTime > storeClosingTime) {
        console.log("*** END ***");
        break;
      }

      if (bookings.length && bookingIdx < bookings.length) {
        const currBooking = bookings[bookingIdx];
        const bookingStart = new Date(`${currBooking.bookingTime}Z`);
        const bookingEnd = new Date(bookingStart);
        bookingEnd.setUTCMinutes(
          bookingEnd.getUTCMinutes() + currBooking.bookingDurationInMinutes
        );
        const conflict = !(
          endTime.getTime() <= bookingStart.getTime() ||
          startTime.getTime() >= bookingEnd.getTime()
        );
        console.log(":: CHECKING BOOKING");
        console.log("How about this time:", startTime, "=>", endTime);
        console.log("Booking time:", bookingStart, "=>", bookingEnd);
        console.log("conflict?:", conflict);
        if (conflict) {
          console.log(1);
          startTime.setTime(bookingEnd.getTime());
          bookingIdx += 1;
        } else {
          console.log(2);
          if (startTime > now) {
            console.log("push 1");
            results.push(startTime.toISOString());
          }
          if (bookings.length && bookingIdx - 1 >= 0) {
            const prevBooking = bookings[bookingIdx - 1];
            const prevBookingStart = new Date(`${prevBooking.bookingTime}Z`);
            const prevBookingEnd = new Date(prevBookingStart);
            prevBookingEnd.setUTCMinutes(
              prevBookingEnd.getUTCMinutes() +
                prevBooking.bookingDurationInMinutes
            );
            if (startTime.getTime() === prevBookingEnd.getTime()) {
              startTime.setUTCMinutes(startTime.getUTCMinutes() + interval * 2);
            } else {
              startTime.setUTCMinutes(startTime.getUTCMinutes() + interval);
            }
          } else {
            startTime.setUTCMinutes(startTime.getUTCMinutes() + interval);
          }
          if (startTime.getTime() === bookingEnd.getTime()) {
            startTime.setUTCMinutes(startTime.getUTCMinutes() + 30);
          }
        }
      } else {
        if (startTime > now) {
          console.log("push 2");
          results.push(startTime.toISOString());
        }
        startTime.setUTCMinutes(startTime.getUTCMinutes() + interval);
      }
    }
    console.log("Results:", results);
    return Promise.resolve(results);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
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
