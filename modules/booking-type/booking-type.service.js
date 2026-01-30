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

  // Create normal, block, and vacation
  async createInitialTypes(studioId) {
    try {
      const model = this.getModel();
      const normal = await model.create({
        name: "Normal",
        studioId: studioId,
        flexibleTime: false,
        internal: false,
        multi_days: false,
        default: true,
        borderColor: "#1cf9b0",
        backgroundColor: "#dafff0",
        fontColor: "#004d3d",
      });
      const block = await model.create({
        name: "Block",
        studioId: studioId,
        flexibleTime: true,
        internal: true,
        multi_days: false,
        default: false,
        borderColor: "#f9d71c",
        backgroundColor: "#fff5aa",
        fontColor: "#594800",
      });
      const vacation = await model.create({
        name: "Vacation",
        studioId: studioId,
        flexibleTime: true,
        internal: true,
        multi_days: true,
        default: false,
        borderColor: "#3d3d3d",
        backgroundColor: "#949494",
        fontColor: "#f7f7f7ff",
      });
      return true;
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
