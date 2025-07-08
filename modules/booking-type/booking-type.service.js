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

export async function getBookingTypeById(id) {
  try {
    const bookingType = await BookingType.findByPk(id);
    return Promise.resolve(bookingType);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
