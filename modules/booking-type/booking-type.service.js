import { BookingType } from "../../db/model_registry.js";

export async function getBookingTypes(studioId) {
  try {
    const bookingTypes = await BookingType.findAll({
      where: {
        studioId,
      },
    });
    return Promise.resolve(bookingTypes);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
