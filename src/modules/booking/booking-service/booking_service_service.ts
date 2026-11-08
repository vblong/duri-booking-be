import { v4 as uuidv4 } from "uuid";
import { Op } from "sequelize";
import { BookingService } from "./booking_service_model.js";
import { ServiceGroup } from "../../service/service-group/service_group_model.js";
import { Service } from "../../service/service/service_model.js";
import { ServiceCatalog } from "../../service/service-catalog/service_catalog_model.js";
import { ServiceExtra } from "../../service/service-extra/service_extra_model.js";

export class BookingServiceService {
  async insertBookingService(bookingId: string, serviceIds: string[]) {
    try {
      await Promise.all(
        serviceIds.map((id: string) =>
          BookingService.create({ id: uuidv4(), bookingId, serviceId: id }),
        ),
      );

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByBookingId(bookingId: string, deep: boolean) {
    try {
      const bs = await BookingService.findAll({
        where: { bookingId },
        raw: true,
      });
      if (deep) {
        const ids = bs.map((b) => b.serviceId);
        let services: any = await Service.findAll({
          where: { id: { [Op.in]: ids } },
          raw: true,
        });
        let serviceGroups: any = await ServiceGroup.findAll({
          where: { id: { [Op.in]: services.map((s: any) => s.serviceGroupId) } },
          raw: true,
        });
        let serviceCatalogs: any = await ServiceCatalog.findAll({
          where: {
            id: { [Op.in]: serviceGroups.map((sg: any) => sg.serviceCatalogId) },
          },
          raw: true,
        });
        const serviceExtras: any = await ServiceExtra.findAll({
          where: { id: { [Op.in]: ids } },
          raw: true,
        });

        services = services.map((s: any) => ({
          ...s,
          serviceExtras: serviceExtras.filter(
            (se: any) => se.serviceId === s.id,
          ),
        }));
        serviceGroups = serviceGroups.map((sg: any) => ({
          ...sg,
          services: services.filter((s: any) => s.serviceGroupId === sg.id),
        }));
        serviceCatalogs = serviceCatalogs.map((sc: any) => ({
          ...sc,
          bookingId,
          serviceGroups: serviceGroups.filter(
            (sg: any) => sg.serviceCatalogId === sc.id,
          ),
        }));
        return serviceCatalogs;
      }
      return bs;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
