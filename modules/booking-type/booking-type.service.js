import { BookingType } from "../../db/model_registry.js";
import { diManager } from "../../main.js";
import { BaseService } from "../core/base-service.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export class BookingTypeService extends BaseService {
  async getById(id) {
    try {
      const model = this.getModel();
      const bookingType = await model.findByPk(id);
      return bookingType;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getStudioByBookingType(id) {
    try {
      const bookingType = await this.getById(id);

      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
      const studio = await studioService.getById(bookingType.studioId);
      return studio;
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
    return bookingTypes;
  } catch (err) {
    throw new Error(err);
  }
}

export async function getBookingTypeById(id) {
  try {
    const bookingType = await BookingType.findByPk(id);
    return bookingType;
  } catch (err) {
    throw new Error(err);
  }
}
