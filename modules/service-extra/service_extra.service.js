import { Op } from "sequelize";
import { ServiceExtra } from "../../db/model_registry.js";
import { BaseService } from "../core/base-service.js";
import { diManager, diManagerV2 } from "../../main.js";
import { DiToken, SERVICE_TOKEN } from "../core/service-token.js";

export class ServiceExtraService extends BaseService {
  async getByServiceId(serviceId, enabled, internal) {
    try {
      const model = this.getModel();
      const se = (
        await model.findAll({
          where: { serviceId: serviceId, enabled: enabled, internal: internal },
        })
      ).map((e) => e.get({ plain: true }));
      return Promise.resolve(se);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async getStudioOfServiceExtra(serviceExtraId) {
    try {
      const model = this.getModel();
      const serviceExtra = await model.findByPk(serviceExtraId);
      if (!serviceExtra)
        throw new Error(`Service extra ${serviceExtraId} not found`);

      const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
      const serviceGroupService = diManager.get(SERVICE_TOKEN.SERVICE_GROUP);
      const serviceCatalogService = diManager.get(
        SERVICE_TOKEN.SERVICE_CATALOG,
      );
      const studioService = diManagerV2.get(DiToken.STUDIO);

      const s = await serviceService.getById(serviceExtra.serviceId);
      const sg = await serviceGroupService.getServiceGroup(s.serviceGroupId);
      const sc = await serviceCatalogService.getById(sg.serviceCatalogId);
      const studio = await studioService.getById(sc.studioId);
      return studio;
    } catch (err) {
      throw new Error(err);
    }
  }

  async isServiceExtraInStudio(serviceExtraId, studioId) {
    try {
      const studio = await this.getStudioOfServiceExtra(serviceExtraId);
      if (!studio) return false;
      return studio.id === studioId;
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function getServiceExtraListByIds(ids) {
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
  } catch (err) {
    throw new Error(err);
  }
}

export async function getServiceExtrasTotalPriceAndDuration(
  serviceExtraIds,
  employeeId,
) {
  try {
    const entries = await ServiceExtra.findAll({
      where: {
        id: {
          [Op.in]: serviceExtraIds,
        },
      },
    });
    const serviceExtraEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
    );
    const see = await serviceExtraEmployeeService.getByServiceExtrasEmployees(
      serviceExtraIds,
      [employeeId],
    );
    const seMap = {};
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
  } catch (err) {
    throw new Error(err);
  }
}

export async function deleteServiceExtra(id) {
  try {
    const serviceExtra = await ServiceExtra.findByPk(id);
    if (!serviceExtra)
      return Promise.reject(new Error("Can't find service extra"));
    if (serviceExtra?.image?.length) deleteFile(serviceExtra.image);
    await serviceExtra.destroy();
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isServiceExtraExisted(id) {
  try {
    const serviceExtra = await ServiceExtra.findByPk(id);
    return Promise.resolve(serviceExtra ? true : false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
