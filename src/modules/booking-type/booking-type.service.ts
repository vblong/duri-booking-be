import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StudioService } from "../studio/studio_service.js";
import { BookingType } from "./booking-type.model.js";

export class BookingTypeService {
  async getById(id: string) {
    try {
      const bookingType = await BookingType.findByPk(id);
      return bookingType;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByStudioId(studioId: string) {
    try {
      const bookingTypes = await BookingType.findAll({
        where: {
          studioId,
        },
      });
      return bookingTypes;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getStudioByBookingType(id: string) {
    try {
      const bookingType = await this.getById(id);
      if (!bookingType) throw newError(ErrorEnum.NotFound);
      const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await studioService.getById(bookingType.studioId);
      return studio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // Create normal, block, and vacation
  async createInitialTypes(studioId: string) {
    try {
      await BookingType.create({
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
      await BookingType.create({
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
      await BookingType.create({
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
    } catch (err: any) {
      throw new Error(err);
    }
  }
}

export async function getBookingTypeById(id: string) {
  try {
    const bookingType = await BookingType.findByPk(id);
    return bookingType;
  } catch (err: any) {
    throw new Error(err);
  }
}
