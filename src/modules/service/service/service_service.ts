import { Op } from "sequelize";
import {
  isPositiveNumberError,
  isStringError,
} from "../../../../helper/endpoint_validator.js";
import { deleteFile } from "../../../../helper/fileUpload.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { ServiceEmployeeService } from "../../studio/service-employee/service-employee.service.js";
import { ServiceExtraEmployeeService } from "../../studio/service-extra-employee/service-extra-employee.service.js";
import { ServiceCatalogService } from "../service-catalog/service_catalog_service.js";
import { ServiceExtraService } from "../service-extra/service_extra.service.js";
import {
  ServiceExtra,
  ServiceExtraAttributes,
} from "../service-extra/service_extra_model.js";
import { ServiceGroupService } from "../service-group/service-groups_service.js";
import { Service, ServiceAttributes } from "./service_model.js";
import { StudioService } from "../../studio/studio_service.js";
import { ServiceCatalogAttributes } from "../service-catalog/service_catalog_model.js";
import {
  ServiceGroup,
  ServiceGroupAttributes,
} from "../service-group/service_group_model.js";
import { ServiceEmployeeAttributes } from "../../studio/service-employee/service-employee.model.js";
import { ServiceExtraEmployeeAttributes } from "../../studio/service-extra-employee/service-extra-employee.model.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

// undefined = leave unchanged, null/"" = clear
function normalizeColor(color: unknown): string | null | undefined {
  if (color === undefined) return undefined;
  if (color === null || color === "") return null;
  if (typeof color !== "string" || !HEX_COLOR_REGEX.test(color))
    throw newError(ErrorEnum.BadRequest);
  return color;
}
export class ServiceService {
  async getByStudio(studioId: string) {
    try {
      const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
      const validStudio = await studioService.studioValid(studioId);
      if (!validStudio) return [];

      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const seService: ServiceExtraService = diManagerV2.get(
        DiToken.SERVICE_EXTRA,
      );
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const employees = await studioEmployeeService.getByStudioId(studioId);
      const allServiceCatalogs = await scService.getByStudioId(studioId);
      const allServiceGroups = (
        await Promise.all(
          allServiceCatalogs.map((e) => sgService.getByServiceCatalogId(e.id)),
        )
      ).flat();
      const allServices = (
        await Promise.all(
          allServiceGroups.map((e) => this.getByServiceGroupId(e.id)),
        )
      ).flat();
      const allServiceExtras = (
        await Promise.all(
          allServices.map((e) => seService.getByServiceId(e.id)),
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
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getAllServicesByStudio(studioId: string) {
    try {
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const seService: ServiceExtraService = diManagerV2.get(
        DiToken.SERVICE_EXTRA,
      );
      const allServiceCatalogs = await scService.getByStudioId(studioId);
      const allServiceGroups = (
        await Promise.all(
          allServiceCatalogs.map((e) => sgService.getByServiceCatalogId(e.id)),
        )
      ).flat();
      const allServices = (
        await Promise.all(
          allServiceGroups.map((e) => this.getByServiceGroupId(e.id)),
        )
      ).flat();
      const allServiceExtras = (
        await Promise.all(
          allServices.map((e) => seService.getByServiceId(e.id)),
        )
      ).flat();
      return {
        serviceCatalogs: allServiceCatalogs,
        serviceGroups: allServiceGroups,
        services: allServices,
        serviceExtras: allServiceExtras,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // # means private function
  #getServicesByEmployee(
    employeeId: string,
    allServiceCatalogs: ServiceCatalogAttributes[],
    allServiceGroups: ServiceGroupAttributes[],
    allServices: ServiceAttributes[],
    allServiceExtras: ServiceExtraAttributes[],
    allServiceEmployees: ServiceEmployeeAttributes[],
    allServiceExtraEmployees: ServiceExtraEmployeeAttributes[],
  ) {
    // Keep only serviceEmployees and serviceExtraEmployees of the provided employeeId
    const filteredServiceEmployees = allServiceEmployees.filter(
      (se) => se.employeeId === employeeId,
    );
    const filteredServiceEmployeeIds = new Set(
      filteredServiceEmployees.map((se) => se.serviceId),
    );
    const seMap: { [key: string]: ServiceEmployeeAttributes } = {};
    for (const se of filteredServiceEmployees) seMap[se.serviceId] = se;

    const filteredServiceExtraEmployees = allServiceExtraEmployees.filter(
      (see) => see.employeeId === employeeId,
    );
    const filteredServiceExtraEmployeeIds = new Set(
      filteredServiceExtraEmployees.map((see) => see.serviceExtraId),
    );
    const seeMap: { [key: string]: ServiceExtraEmployeeAttributes } = {};
    for (const see of filteredServiceExtraEmployees)
      seeMap[see.serviceExtraId] = see;

    // Keep only serviceExtras that are assigned to this employee & convert to ids array
    let filteredServiceExtras = allServiceExtras.filter((serviceExtra) =>
      filteredServiceExtraEmployeeIds.has(serviceExtra.id),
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
      filteredServiceEmployeeIds.has(service.id),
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

  async getByServiceGroupId(serviceGroupId: string) {
    try {
      const s = (
        await Service.findAll({
          where: {
            serviceGroupId: serviceGroupId,
          },
        })
      ).map((s) => s.get({ plain: true }));
      return s;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getStudioOfService(serviceId: string) {
    try {
      const service = await Service.findByPk(serviceId);
      if (!service) throw newError(ErrorEnum.NotFound);

      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);

      const sg = await sgService.getById(service.serviceGroupId);
      if (!sg) throw newError(ErrorEnum.NotFound);
      const sc = await scService.getById(sg.serviceCatalogId);
      if (!sc) throw newError(ErrorEnum.NotFound);
      const studio = await studioService.getById(sc.studioId);
      return studio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getById(id: string) {
    try {
      const service = await Service.findByPk(id);
      return service;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByIds(ids: string[]) {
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
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async isServiceInStudio(serviceId: string, studioId: string) {
    try {
      const studio = await this.getStudioOfService(serviceId);
      if (!studio) return false;
      return studio.id === studioId;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async create(input: {
    id: string;
    image: string;
    name: string;
    description: string;
    price: number;
    durationInMinutes: number;
    serviceGroupId: string;
    createdBy: string;
    color?: string | null;
  }) {
    try {
      const { name, price, durationInMinutes, createdBy, serviceGroupId } =
        input;
      let error;
      error =
        isStringError(name, "name") ||
        isPositiveNumberError(price, "price") ||
        isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
        isStringError(createdBy, "createdBy") ||
        isStringError(serviceGroupId, "serviceGroupId");
      if (error) throw error;
      const color = normalizeColor(input.color);

      const sg = await ServiceGroup.findByPk(serviceGroupId);
      if (!sg) throw newError(ErrorEnum.NotFound);

      // Get the count of existing services in the specific serviceGroupId
      const sortOrder = await Service.count({
        where: {
          serviceGroupId: serviceGroupId,
        },
      });

      const newService = await Service.create({
        ...input,
        ...(color !== undefined && { color }),
        sortOrder,
      });
      return newService;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(input: {
    id: string;
    name: string;
    description: string;
    price: number;
    durationInMinutes: number;
    sortOrder: number;
    color?: string | null;
  }) {
    try {
      const { id, name, price, durationInMinutes, sortOrder } = input;
      const error =
        isStringError(id, "id") ||
        isStringError(name, "name") ||
        isPositiveNumberError(sortOrder, "sortOrder") ||
        isPositiveNumberError(price, "price") ||
        isPositiveNumberError(durationInMinutes, "durationInMinutes");

      if (error) throw error;
      const color = normalizeColor(input.color);

      const service = await Service.findByPk(id);
      if (!service) throw newError(ErrorEnum.NotFound);

      await service.update({
        ...input,
        ...(color !== undefined && { color }),
      });
      return service;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async changeImage(id: string, filename: string) {
    try {
      const service = await Service.findByPk(id);
      if (!service) throw newError(ErrorEnum.NotFound);

      const oldFilename = service.image;
      if (oldFilename) await deleteFile(oldFilename);

      service.image = filename;
      await service.save();

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: string) {
    try {
      const service = await Service.findByPk(id);
      if (!service) throw newError(ErrorEnum.NotFound);

      const seService: ServiceExtraService = diManagerV2.get(
        DiToken.SERVICE_EXTRA,
      );

      // Delete its service extras
      const serviceExtras = await ServiceExtra.findAll({
        where: {
          serviceId: id,
        },
      });
      await Promise.all(
        serviceExtras.map((se) => {
          const xtraId = se.id;
          return seService.delete(xtraId);
        }),
      );

      if (service?.image?.length) await deleteFile(service.image);
      await service.destroy();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getTotalPriceAndDurationByEmployeeId(
    serviceIds: string[],
    employeeId: string,
  ) {
    try {
      const entries = await Service.findAll({
        where: {
          id: {
            [Op.in]: serviceIds,
          },
        },
      });
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const se = await serviceEmployeeService.getByServicesEmployees(
        serviceIds,
        [employeeId],
      );
      const seMap: any = {};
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
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
