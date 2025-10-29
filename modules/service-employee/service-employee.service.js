import { Op } from "sequelize";
import { models, StudioEmployee } from "../../db/model_registry.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import { isServiceExisted } from "../service/service_service.js";
import { BaseService } from "../core/base-service.js";
import { diManager } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export class ServiceEmployeeService extends BaseService {
  async getByServiceId(serviceId) {
    try {
      const model = this.getModel();
      const se = (await model.findAll({ where: { serviceId: serviceId } })).map(
        (e) => e.get({ plain: true })
      );
      return Promise.resolve(se);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async getByStudioId(studioId) {
    try {
      const serviceEmployeeModel = models["ServiceEmployee"];
      const employees = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
        },
      });
      const employeeIds = employees.map(
        (e) => e.get({ plain: true }).employeeId
      );
      const serviceEmployees = await serviceEmployeeModel.findAll({
        where: {
          employeeId: {
            [Op.in]: employeeIds,
          },
        },
      });
      return serviceEmployees;
    } catch (err) {
      throw new Error(err);
    }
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

      const allServiceEmployeesOfStudio = (
        await this.getByStudioId(studioId)
      ).map((e) => e.get({ plain: true }));
      const filteredByEmployeeId = allServiceEmployeesOfStudio.filter(
        (e) => e.employeeId === employeeId
      );
      return filteredByEmployeeId;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByServicesEmployees(serviceIds, employeeIds) {
    try {
      const model = this.getModel();
      return (
        await model.findAll({
          where: {
            serviceId: {
              [Op.in]: serviceIds,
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
   *
   * @param {*} actorId : id of employee who is performing this update
   * @param {*} servicesEmployees: array of
   * {
   *  employeeId: string,
   *  serviceId: string,
   *  price: number
   *  durationInMinutes: number
   * }
   * - If price or durationInMInutes = -1 then this is a remove operation
   */
  async multiUpdate(input) {
    try {
      const { studioId, actorId, changedServices } = input;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);

      const canManage = await studioEmployeeService.canManageStudio(
        actorId,
        studioId
      );

      if (!canManage) throw new Error("Prohibited");

      // Check if service is belonged to the studio
      for (const se of changedServices) {
        const { serviceId } = se;
        const studio = await serviceService.getStudioOfService(serviceId);
        if (studio?.id !== studioId)
          throw new Error(`Service ${serviceId} not belong to studio`);
      }

      // Perform the update
      const model = this.getModel();
      await Promise.all(
        changedServices.map(async (se) => {
          const { employeeId, serviceId, price, durationInMinutes } = se;
          const entry = await model.findOne({
            where: {
              serviceId,
              employeeId,
            },
          });
          if (entry) {
            // Delete
            if (price === -1 || durationInMinutes === -1) {
              return this.delete({ employeeId, serviceId }, false);
            }

            // Update
            return this.update(se);
          }

          // Create
          if (price >= 0 && durationInMinutes >= 0)
            return this.create({ ...se, studioId });
          return false;
        })
      );

      return true;
    } catch (err) {
      throw new Error(err);
    }
  }

  async create(input) {
    const { studioId, serviceId, employeeId, durationInMinutes, price } = input;
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    const error =
      isStringError(studioId, "studioId") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(serviceId, "serviceId") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
      isPositiveNumberError(price, "price");
    if (error) return Promise.reject(new Error(error));
    const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
      employeeId,
      studioId
    );
    if (!employeeInStudio)
      return Promise.reject(new Error("Employee not in studio"));
    const serviceExisted = await isServiceExisted(serviceId);
    if (!serviceExisted) return Promise.reject(new Error("Service not found"));

    const serviceEmployeeModel = this.getModel();

    const serviceEmployee = await serviceEmployeeModel.create(input);
    return Promise.resolve(serviceEmployee);
  }

  async update(input) {
    const { serviceId, employeeId, durationInMinutes, price } = input;
    const model = this.getModel();
    const results = await model.findAll({
      where: {
        employeeId: employeeId,
        serviceId: serviceId,
      },
    });
    if (!results.length) return Promise.reject(new Error("Not found"));
    const serviceEmployee = results[0];
    serviceEmployee.durationInMinutes = durationInMinutes;
    serviceEmployee.price = price;
    await serviceEmployee.save();
    return Promise.resolve(serviceEmployee);
  }

  async delete(input, checkExistence = true) {
    const { serviceId, employeeId } = input;
    const error = isStringError(serviceId) || isStringError(employeeId);
    if (error) throw new Error(error);
    const model = this.getModel();
    const results = await model.findAll({
      where: {
        employeeId: employeeId,
        serviceId: serviceId,
      },
    });
    if (!results.length && checkExistence) throw new Error("Not found");
    const serviceEmployee = results[0];
    await serviceEmployee.destroy();
    return true;
  }
}
