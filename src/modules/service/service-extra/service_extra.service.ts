import { Op } from "sequelize";
import { diManager, diManagerV2 } from "../../../../main.js";
import {
  DiToken,
  SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { ServiceExtra } from "./service_extra_model.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { ServiceGroupService } from "../service-group/service-groups_service.js";
import { ServiceCatalogService } from "../service-catalog/service_catalog_service.js";
import { StudioService } from "../../studio/studio_service.js";
import { deleteFile } from "../../../../helper/fileUpload.js";
import { ServiceExtraEmployeeService } from "../../studio/service-extra-employee/service-extra-employee.service.js";
import { ServiceService } from "../service/service_service.js";

export class ServiceExtraService {
  async getByServiceId(serviceId: string) {
    try {
      const se = (
        await ServiceExtra.findAll({
          where: { serviceId: serviceId },
        })
      ).map((e) => e.get({ plain: true }));
      return se;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getStudioOfServiceExtra(serviceExtraId: string) {
    try {
      const serviceExtra = await ServiceExtra.findByPk(serviceExtraId);
      if (!serviceExtra) throw newError(ErrorEnum.NotFound);

      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);

      const s = await serviceService.getById(serviceExtra.serviceId);
      if (!s) throw newError(ErrorEnum.NotFound);
      const sg = await sgService.getById(s.serviceGroupId);
      if (!sg) throw newError(ErrorEnum.NotFound);
      const sc = await scService.getById(sg.serviceCatalogId);
      if (!sc) throw newError(ErrorEnum.NotFound);
      const studio = await studioService.getById(sc.studioId);
      return studio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async isServiceExtraInStudio(serviceExtraId: string, studioId: string) {
    try {
      const studio = await this.getStudioOfServiceExtra(serviceExtraId);
      if (!studio) return false;
      return studio.id === studioId;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByIds(ids: string[]) {
    try {
      const entries = await ServiceExtra.findAll({
        where: {
          id: {
            [Op.in]: ids,
          },
        },
        raw: true,
      });
      return entries;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getTotalPriceAndDurationByEmployeeId(
    serviceExtraIds: string[],
    employeeId: string,
  ) {
    try {
      const entries = await ServiceExtra.findAll({
        where: {
          id: {
            [Op.in]: serviceExtraIds,
          },
        },
      });
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const see = await serviceExtraEmployeeService.getByServiceExtrasEmployees(
        serviceExtraIds,
        [employeeId],
      );
      const seMap: any = {};
      for (const e of see) seMap[e.serviceExtraId] = e;
      const totalPrice = entries.reduce(
        (acc, service) => acc + (seMap[service.id]?.price ?? service.price),
        0,
      );
      const totalDuration = entries.reduce(
        (acc, service) =>
          acc +
          (seMap[service.id]?.durationInMinutes ?? service.durationInMinutes),
        0,
      );
      return { totalPrice, totalDuration };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: string) {
    try {
      const serviceExtra = await ServiceExtra.findByPk(id);
      if (!serviceExtra) throw newError(ErrorEnum.NotFound);
      if (serviceExtra?.image?.length) await deleteFile(serviceExtra.image);
      await serviceExtra.destroy();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
