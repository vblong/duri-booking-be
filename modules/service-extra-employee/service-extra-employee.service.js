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
      return Promise.resolve(se);
    } catch (err) {
      return Promise.reject(new Error(err));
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

  async delete(input) {
    const { serviceExtraId, employeeId } = input;
    const error = isStringError(serviceExtraId) || isStringError(employeeId);
    if (error) return Promise.reject(new Error(error));
    const model = this.getModel();
    const results = await model.findAll({
      where: {
        employeeId: employeeId,
        serviceExtraId: serviceExtraId,
      },
    });
    if (!results.length) return Promise.reject(new Error("Not found"));
    const serviceExtraEmployee = results[0];
    await serviceExtraEmployee.destroy();
    return Promise.resolve(true);
  }
}
