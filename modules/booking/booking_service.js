import { v4 as uuidv4 } from "uuid";
import { Booking } from "../../db/model_registry.js";
import { endpointBadRequest } from "../../helper/endpoint_helper.js";
import {
  isArrayError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import {
  sendBookingConfirmationEmail,
  sendBookingConfirmationEmailAdmin,
} from "../../helper/mailSender.js";
import { insertBookingService } from "../booking-service/booking_service_service.js";
import { getServicesTotalPriceAndDuration } from "../service/service_service.js";
import { getById } from "../user/user_service.js";
import { getBookingTypeById } from "../booking-type/booking-type.service.js";
import {
  date2DBString,
  date2GermanString,
  germanString2Date,
} from "../../helper/date_helper.js";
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
      if (flexibleTime) {
        error =
          isStringError(name, "name") ||
          isStringError(bookingEndTime, "bookingEndTime");
      } else error = isArrayError(serviceIds, "serviceIds");

      if (internal) error = isStringError(bookingEndTime, "bookingEndTime");
    }

    if (error) return Promise.reject(new Error(error));

    // Validate that bookingEndTime is larger than bookingTime if bookingEndTime is provided
    if (bookingEndTime) {
      const startTime = germanString2Date(bookingTime);
      const endTime = germanString2Date(bookingEndTime);
      if (endTime <= startTime) {
        return Promise.reject(new Error("bookingEndTime must be larger than bookingTime"));
      }
    }

    const employee = await getById(employeeId);
    if (!employee) {
      return endpointBadRequest(res, "Can't find employee");
    }

    const { totalPrice, totalDuration } =
      await getServicesTotalPriceAndDuration(serviceIds);
    // Compute total duration

    const startTime = germanString2Date(bookingTime);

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
        totalDuration: finalTotalDuration,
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
