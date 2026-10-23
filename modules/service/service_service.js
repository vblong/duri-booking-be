import { Op, where } from "sequelize";
import { Service, ServiceExtra } from "../../db/model_registry.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import { deleteFile } from "../../helper/fileUpload.js";
import { isServiceGroupExisted } from "../service-group/service-groups_service.js";
import { deleteServiceExtra } from "../service-extra/service_extra.service.js";
import { BaseService } from "../core/base-service.js";
import { diManager, diManagerV2 } from "../../main.js";
import { DiToken, SERVICE_TOKEN } from "../core/service-token.js";

export class ServiceService extends BaseService {
  async getByStudio(studioId) {
    try {
      const studioService = diManagerV2.get(DiToken.STUDIO);
      const validStudio = await studioService.studioValid(studioId);
      if (!validStudio) return [];

      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const serviceCatalogService = diManager.get(
        SERVICE_TOKEN.SERVICE_CATALOG,
      );
      const serviceGroupService = diManager.get(SERVICE_TOKEN.SERVICE_GROUP);
      const serviceExtraService = diManager.get(SERVICE_TOKEN.SERVICE_EXTRA);
      const serviceEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EMPLOYEE,
      );
      const serviceExtraEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
      );
      const employees = await studioEmployeeService.getByStudioId(studioId);
      const allServiceCatalogs =
        await serviceCatalogService.getByStudioId(studioId);
      const allServiceGroups = (
        await Promise.all(
          allServiceCatalogs.map((e) =>
            serviceGroupService.getByServiceCatalogId(e.id),
          ),
        )
      ).flat();
      const allServices = (
        await Promise.all(
          allServiceGroups.map((e) =>
            this.getByServiceGroupId(e.id, true, false),
          ),
        )
      ).flat();
      const allServiceExtras = (
        await Promise.all(
          allServices.map((e) =>
            serviceExtraService.getByServiceId(e.id, true, false),
          ),
        )
      ).flat();
      const allServiceEmployees = (
        await Promise.all(
          allServices.map((e) => serviceEmployeeService.getByServiceId(e.id)),
        )
      ).flat();
      const allServiceExtraEmployees = (
        await Promise.all(
          allServiceExtras.map((e) =>
            serviceExtraEmployeeService.getByServiceExtraId(e.id),
          ),
        )
      ).flat();

      const results = [];
      for (const e of employees) {
        results.push({
          employee: { ...e },
          serviceCatalogs: [
            ...this.#getServicesByEmployee(
              e.id,
              allServiceCatalogs,
              allServiceGroups,
              allServices,
              allServiceExtras,
              allServiceEmployees,
              allServiceExtraEmployees,
            ),
          ],
        });
      }
      return results;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getAllServicesByStudio(studioId) {
    try {
      const serviceCatalogService = diManager.get(
        SERVICE_TOKEN.SERVICE_CATALOG,
      );
      const serviceGroupService = diManager.get(SERVICE_TOKEN.SERVICE_GROUP);
      const serviceExtraService = diManager.get(SERVICE_TOKEN.SERVICE_EXTRA);
      const allServiceCatalogs =
        await serviceCatalogService.getByStudioId(studioId);
      const allServiceGroups = (
        await Promise.all(
          allServiceCatalogs.map((e) =>
            serviceGroupService.getByServiceCatalogId(e.id),
          ),
        )
      ).flat();
      const allServices = (
        await Promise.all(
          allServiceGroups.map((e) =>
            this.getByServiceGroupId(e.id, true, false),
          ),
        )
      ).flat();
      const allServiceExtras = (
        await Promise.all(
          allServices.map((e) =>
            serviceExtraService.getByServiceId(e.id, true, false),
          ),
        )
      ).flat();
      return {
        serviceCatalogs: allServiceCatalogs,
        serviceGroups: allServiceGroups,
        services: allServices,
        serviceExtras: allServiceExtras,
      };
    } catch (err) {
      throw new Error(err);
    }
  }

  #getServicesByEmployee(
    employeeId,
    allServiceCatalogs,
    allServiceGroups,
    allServices,
    allServiceExtras,
    allServiceEmployees,
    allServiceExtraEmployees,
  ) {
    // Keep only serviceEmployees and serviceExtraEmployees of the provided employeeId
    const filteredServiceEmployees = allServiceEmployees.filter(
      (se) => se.employeeId === employeeId,
    );
    const filteredServiceEmployeeIds = filteredServiceEmployees.map(
      (se) => se.serviceId,
    );
    const seMap = {};
    for (const se of filteredServiceEmployees) seMap[se.serviceId] = se;

    const filteredServiceExtraEmployees = allServiceExtraEmployees.filter(
      (see) => see.employeeId === employeeId,
    );
    const filteredServiceExtraEmployeeIds = filteredServiceExtraEmployees.map(
      (see) => see.serviceExtraId,
    );
    const seeMap = {};
    for (const see of filteredServiceExtraEmployees)
      seeMap[see.serviceExtraId] = see;

    // Keep only serviceExtras that are assigned to this employee & convert to ids array
    let filteredServiceExtras = allServiceExtras.filter((serviceExtra) =>
      filteredServiceExtraEmployeeIds.includes(serviceExtra.id),
    );
    // apply modified price & durationInMinutes
    filteredServiceExtras = filteredServiceExtras.map((see) => ({
      ...see,
      price: seeMap[see.id]?.price ?? see.price,
      durationInMinutes:
        seeMap[see.id]?.durationInMinutes ?? see.durationInMinutes,
    }));

    // Keep only services that are assigned to this employee & convert to ids array
    let filteredServices = allServices.filter((service) =>
      filteredServiceEmployeeIds.includes(service.id),
    );
    // apply modified price & durationInMinutes
    filteredServices = filteredServices.map((se) => ({
      ...se,
      price: seMap[se.id]?.price ?? se.price,
      durationInMinutes:
        seMap[se.id]?.durationInMinutes ?? se.durationInMinutes,
    }));

    // Merge serviceExtras into services but keep only those which has corresponding parent service
    filteredServices = filteredServices.map((s) => {
      return {
        ...s,
        serviceExtras: filteredServiceExtras.filter(
          (se) => se.serviceId === s.id,
        ),
      };
    });

    // Keep only serviceGroups that have at least one filtered services
    let filteredServiceGroups = allServiceGroups.filter((sg) =>
      filteredServices.map((s) => s.serviceGroupId).includes(sg.id),
    );
    filteredServiceGroups = filteredServiceGroups.map((sg) => {
      return {
        ...sg,
        services: filteredServices.filter((s) => s.serviceGroupId === sg.id),
      };
    });

    // Keep only serviceCatalogs that have at least one filtered serviceGroup
    let filteredServiceCatalogs = allServiceCatalogs.filter((sc) =>
      filteredServiceGroups.map((sg) => sg.serviceCatalogId).includes(sc.id),
    );
    filteredServiceCatalogs = filteredServiceCatalogs.map((sc) => {
      return {
        ...sc,
        serviceGroups: filteredServiceGroups.filter(
          (sg) => sg.serviceCatalogId === sc.id,
        ),
      };
    });

    return filteredServiceCatalogs;
  }

  async getByServiceGroupId(serviceGroupId, enabled, internal) {
    try {
      const model = this.getModel();
      const s = (
        await model.findAll({
          where: {
            serviceGroupId: serviceGroupId,
            enabled: enabled,
            internal: internal,
          },
        })
      ).map((s) => s.get({ plain: true }));
      return Promise.resolve(s);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async canManage(serviceId, actorId) {
    try {
      const studio = await this.getStudioOfService(serviceId);
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManage = await studioEmployeeService.canManageStudio(
        actorId,
        studio.id,
      );
      return canManage;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getStudioOfService(serviceId) {
    try {
      const model = this.getModel();
      const service = await model.findByPk(serviceId);
      if (!service) throw new Error("Service not found");

      const serviceGroupService = diManager.get(SERVICE_TOKEN.SERVICE_GROUP);
      const serviceCatalogService = diManager.get(
        SERVICE_TOKEN.SERVICE_CATALOG,
      );
      const studioService = diManagerV2.get(DiToken.STUDIO);

      const sg = await serviceGroupService.getServiceGroup(
        service.serviceGroupId,
      );
      const sc = await serviceCatalogService.getById(sg.serviceCatalogId);
      const studio = await studioService.getById(sc.studioId);
      return studio;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getById(id) {
    try {
      const model = this.getModel();
      const service = await model.findByPk(id);
      return service;
    } catch (err) {
      throw new Error(err);
    }
  }

  async isServiceInStudio(serviceId, studioId) {
    try {
      const studio = await this.getStudioOfService(serviceId);
      if (!studio) return false;
      return studio.id === studioId;
    } catch (err) {
      throw new Error(err);
    }
  }
}

// TODO DEPRECATED
export async function getServiceById(id) {
  try {
    const service = await Service.findByPk(id);
    return Promise.resolve(service);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getServiceListByIds(ids) {
  try {
    const entries = await Service.findAll({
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

export async function createService(input) {
  try {
    const {
      name,
      description,
      price,
      durationInMinutes,
      createdBy,
      serviceGroupId,
    } = input;
    let error;
    error =
      isStringError(name, "name") ||
      isPositiveNumberError(price, "price") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
      isStringError(createdBy, "createdBy") ||
      isStringError(serviceGroupId, "serviceGroupId");
    if (error) return Promise.reject(error);

    if (!(await isServiceGroupExisted(serviceGroupId)))
      return Promise.reject(new Error("Can't find service group"));

    // Get the count of existing services in the specific serviceGroupId
    const existingServices = await Service.count({
      where: {
        serviceGroupId: serviceGroupId,
      },
    });
    const sortOrder = existingServices;

    const newService = await Service.create({
      ...input,
      sortOrder,
    });
    return Promise.resolve(newService);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function updateService(input) {
  try {
    const { id, name, description, price, durationInMinutes, sortOrder } =
      input;
    const error =
      isStringError(id, "id") ||
      isStringError(name, "name") ||
      isPositiveNumberError(sortOrder, "sortOrder") ||
      isPositiveNumberError(price, "price") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes");

    if (error) return Promise.reject(error);

    const service = await Service.findByPk(id);
    if (!service) return Promise.reject(new Error("Can't find service"));

    await service.update(input);
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function changeServiceImage(id, filename) {
  try {
    const service = await Service.findByPk(id);
    if (!service) return Promise.resolve(false);

    const oldFilename = service.image;
    if (oldFilename) deleteFile(oldFilename);

    service.image = filename;
    await service.save();

    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function deleteService(id) {
  try {
    const service = await Service.findByPk(id);
    if (!service) return Promise.reject(new Error("Can't find service"));

    // Delete its service extras
    const serviceExtras = await ServiceExtra.findAll({
      where: {
        serviceId: id,
      },
    });
    await Promise.all(
      serviceExtras.map((se) => {
        const xtraId = se.id;
        return deleteServiceExtra(xtraId);
      }),
    );

    if (service?.image?.length) deleteFile(service.image);
    await service.destroy();
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isServiceExisted(id) {
  try {
    const service = await Service.findByPk(id);
    return Promise.resolve(service ? true : false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getServicesTotalPriceAndDuration(serviceIds, employeeId) {
  try {
    const entries = await Service.findAll({
      where: {
        id: {
          [Op.in]: serviceIds,
        },
      },
    });
    const serviceEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EMPLOYEE,
    );
    const se = await serviceEmployeeService.getByServicesEmployees(serviceIds, [
      employeeId,
    ]);
    const seMap = {};
    for (const e of se) seMap[e.serviceId] = e;
    let totalPrice = entries.reduce(
      (acc, service) => acc + (seMap[service.id]?.price ?? service.price),
      0,
    );
    let totalDuration = entries.reduce(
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
