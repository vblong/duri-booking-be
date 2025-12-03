import { Op } from "sequelize";
import { StudioEmployee } from "../../db/model_registry.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import { BaseService } from "../core/base-service.js";
import { isServiceExtraExisted } from "../service-extra/service_extra.service.js";
import { diManager } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export class ServiceExtraEmployeeService extends BaseService {
  async getByServiceExtraId(serviceExtraId) {
    try {
      const model = this.getModel();
      const se = (
        await model.findAll({ where: { serviceExtraId: serviceExtraId } })
      ).map((e) => e.get({ plain: true }));
      return se;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByStudioId(studioId) {
    const model = this.getModel();
    const employees = await StudioEmployee.findAll({
      where: {
        studioId: studioId,
      },
    });
    const employeeIds = employees.map((e) => e.get({ plain: true }).employeeId);
    const serviceExtraEmployees = await model.findAll({
      where: {
        employeeId: {
          [Op.in]: employeeIds,
        },
      },
    });
    return Promise.resolve(serviceExtraEmployees);
  }

  async getByStudioEmployee(studioId, employeeId, actorId) {
    try {
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actorId,
        studioId
      );
      if (!canManageStudio) throw new Error("Prohibited");

      const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
        employeeId,
        studioId
      );
      if (!employeeInStudio)
        throw new Error("Employee not belong to the studio");

      const allServiceExtraEmployeesOfStudio = (
        await this.getByStudioId(studioId)
      ).map((e) => e.get({ plain: true }));
      const filteredByEmployeeId = allServiceExtraEmployeesOfStudio.filter(
        (e) => e.employeeId === employeeId
      );
      return filteredByEmployeeId;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByServiceExtrasEmployees(serviceExtraIds, employeeIds) {
    try {
      const model = this.getModel();
      return (
        await model.findAll({
          where: {
            serviceExtraId: {
              [Op.in]: serviceExtraIds,
            },
            employeeId: {
              [Op.in]: employeeIds,
            },
          },
        })
      ).map((e) => e.get({ plain: true }));
    } catch (err) {
      throw new Error(err);
    }
  }

  /**
   * @param {*} studioId: id of the studio
   * @param {*} actorId : id of employee who is performing this update
   * @param {*} changedServices: array of
   * {
   *  employeeId: string,
   *  serviceId: string,
   *  price: number
   *  durationInMinutes: number
   * }
   * - If price or durationInMinutes = -1 then this is a remove operation
   */
  async multiUpdate(input) {
    try {
      const { studioId, actorId, changedServices } = input;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const serviceExtraService = diManager.get(SERVICE_TOKEN.SERVICE_EXTRA);
      const canManage = await studioEmployeeService.canManageStudio(
        actorId,
        studioId
      );

      if (!canManage) throw new Error("Prohibited");

      // Check if service belongs to the studio
      for (const see of changedServices) {
        const { serviceExtraId } = see;
        const studio = await serviceExtraService.getStudioOfServiceExtra(
          serviceExtraId
        );
        if (studio?.id !== studioId)
          throw new Error(`Service ${serviceExtraId} not belong to the studio`);
      }

      // Perform the update
      const model = this.getModel();
      await Promise.all(
        changedServices.map(async (see) => {
          const { employeeId, serviceExtraId, price, durationInMinutes } = see;

          const entry = await model.findOne({
            where: {
              serviceExtraId,
              employeeId,
            },
          });

          if (entry) {
            // Delete
            if (price === -1 || durationInMinutes === -1)
              return this.delete({ employeeId, serviceExtraId }, false);

            // Update
            return this.update(see);
          }

          // Create
          if (price >= 0 && durationInMinutes >= 0)
            return this.create({ ...see, studioId });
          return false;
        })
      );
      return true;
    } catch (err) {
      throw new Error(err);
    }
  }

  async create(input) {
    const { studioId, serviceExtraId, employeeId, durationInMinutes, price } =
      input;
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    const error =
      isStringError(studioId, "studioId") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(serviceExtraId, "serviceExtraId") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
      isPositiveNumberError(price, "price");
    if (error) return Promise.reject(new Error(error));
    const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
      employeeId,
      studioId
    );
    if (!employeeInStudio)
      return Promise.reject(new Error("Employee not in studio"));
    const serviceExtraExisted = await isServiceExtraExisted(serviceExtraId);
    if (!serviceExtraExisted)
      return Promise.reject(new Error("Service extra not found"));

    const serviceExtraEmployeeModel = this.getModel();

    const serviceExtraEmployee = await serviceExtraEmployeeModel.create(input);
    return Promise.resolve(serviceExtraEmployee);
  }

  async update(input) {
    const { serviceExtraId, employeeId, durationInMinutes, price } = input;
    const model = this.getModel();
    const results = await model.findAll({
      where: {
        employeeId: employeeId,
        serviceExtraId: serviceExtraId,
      },
    });
    if (!results.length) return Promise.reject(new Error("Not found"));
    const serviceExtraEmployee = results[0];
    serviceExtraEmployee.durationInMinutes = durationInMinutes;
    serviceExtraEmployee.price = price;
    await serviceExtraEmployee.save();
    return Promise.resolve(serviceExtraEmployee);
  }

  async delete(input, checkExistence = true) {
    const { serviceExtraId, employeeId } = input;
    const error = isStringError(serviceExtraId) || isStringError(employeeId);
    if (error) throw new Error(error);
    const model = this.getModel();
    const results = await model.findAll({
      where: {
        employeeId: employeeId,
        serviceExtraId: serviceExtraId,
      },
    });
    if (!results.length && checkExistence) throw new Error("Not found");
    const serviceExtraEmployee = results[0];
    await serviceExtraEmployee.destroy();
    return true;
  }
}
