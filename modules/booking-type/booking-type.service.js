import { BookingType } from "../../db/model_registry.js";
import { BaseService } from "../core/base-service.js";

export class BookingTypeService extends BaseService {
  async getById(id) {
    try {
      const model = this.getModel();
      const bookingType = await model.findByPk(id);
      return Promise.resolve(bookingType);
    } catch (err) {
      throw new Error(err);
    }
  }
}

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
