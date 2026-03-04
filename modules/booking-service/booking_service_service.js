import { BookingService } from "../../db/model_registry.js";
import { v4 as uuidv4 } from "uuid";
import { BaseService } from "../core/base-service.js";

export async function insertBookingService(bookingId, serviceIds) {
  try {
    for (const id of serviceIds) {
      await BookingService.create({
        id: uuidv4(),
        bookingId: bookingId,
        serviceId: id,
      });
    }
    return true;
  } catch (err) {
    throw new Error(err);
  }
}

export class BookingServiceService extends BaseService {
  async getByBookingId(bookingId) {
    try {
      const model = this.getModel();
      const bs = await model.findAll({ where: { bookingId }, raw: true });
      return bs;
    } catch (err) {
      throw new Error(err);
    }
  }
}