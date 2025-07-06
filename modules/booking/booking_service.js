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
export async function create(input, adminOverride) {
  try {
    const {
      name,
      email,
      phone,
      notes,
      bookingTime,
      customerId,
      serviceIds,
      employeeId,
    } = input;
    console.log("input is", input);
    let error =
      isStringError(name, "name") ||
      isStringError(email, "email") ||
      isStringError(phone, "phone") ||
      isStringError(notes, "notes") ||
      isStringError(phone, "phone") ||
      isStringError(bookingTime, "bookingTime") ||
      isArrayError(serviceIds, "serviceIds") ||
      isStringError(employeeId, "employeeId");

    if (error) return Promise.reject(new Error(error));

    const employee = await getById(employeeId);
    if (!employee) {
      return endpointBadRequest(res, "Can't find employee");
    }

    const { totalPrice, totalDuration } =
      await getServicesTotalPriceAndDuration(serviceIds);
    // // Compute total duration

    const startTime = new Date(`${bookingTime}Z`);
    const endTime = new Date(startTime);
    endTime.setMinutes(startTime.getMinutes() + totalDuration);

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
      bookingTime: startTime.toISOString().slice(0, 19).replace("T", " "),
      bookingDurationInMinutes: totalDuration,
      bookingTotalPrice: totalPrice,
      paymentType: "Vor Ort",
      paymentStatus: "pending",
      employeeId: employeeId,
    });

    await insertBookingService(generatedBookingId, serviceIds);

    const emailBookingObj = {
      generatedBookingId,
      name,
      email,
      phone,
      notes,
      startTime,
      totalDuration,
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

    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
