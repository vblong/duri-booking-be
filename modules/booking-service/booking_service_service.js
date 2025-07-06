import { BookingService } from "../../db/model_registry.js";
import { v4 as uuidv4 } from "uuid";

export async function insertBookingService(bookingId, serviceIds) {
  try {
    for (const id of serviceIds) {
      await BookingService.create({
        id: uuidv4(),
        bookingId: bookingId,
        serviceId: id,
      });
    }
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
