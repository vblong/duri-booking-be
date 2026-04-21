import {
  BookingService,
  Service,
  ServiceCatalog,
  ServiceExtra,
  ServiceGroup,
} from "../../db/model_registry.js";
import { v4 as uuidv4 } from "uuid";
import { BaseService } from "../core/base-service.js";
import { Op } from "sequelize";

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
  async getByBookingId(bookingId, deep) {
    try {
      const model = this.getModel();
      const bs = await model.findAll({ where: { bookingId }, raw: true });
      if (deep) {
        const ids = bs.map((b) => b.serviceId);
        let services = await Service.findAll({
          where: { id: { [Op.in]: ids } },
          raw: true,
        });
        let serviceGroups = await ServiceGroup.findAll({
          where: { id: { [Op.in]: services.map((s) => s.serviceGroupId) } },
          raw: true,
        });
        let serviceCatalogs = await ServiceCatalog.findAll({
          where: {
            id: { [Op.in]: serviceGroups.map((sg) => sg.serviceCatalogId) },
          },
          raw: true,
        });
        const serviceExtras = await ServiceExtra.findAll({
          where: { id: { [Op.in]: ids } },
          raw: true,
        });

        services = services.map((s) => ({
          ...s,
          serviceExtras: serviceExtras.filter((se) => se.serviceId === s.id),
        }));
        serviceGroups = serviceGroups.map((sg) => ({
          ...sg,
          services: services.filter((s) => s.serviceGroupId === sg.id),
        }));
        serviceCatalogs = serviceCatalogs.map((sc) => ({
          ...sc,
          bookingId,
          serviceGroups: serviceGroups.filter(
            (sg) => sg.serviceCatalogId === sc.id,
          ),
        }));
        return serviceCatalogs;
      }
      return bs;
    } catch (err) {
      throw new Error(err);
    }
  }
}
