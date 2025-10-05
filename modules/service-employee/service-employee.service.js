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
    const serviceEmployeeModel = models["ServiceEmployee"];
    const employees = await StudioEmployee.findAll({
      where: {
        studioId: studioId,
      },
    });
    const employeeIds = employees.map((e) => e.get({ plain: true }).employeeId);
    const serviceEmployees = await serviceEmployeeModel.findAll({
      where: {
        employeeId: {
          [Op.in]: employeeIds,
        },
      },
    });
    return Promise.resolve(serviceEmployees);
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

  async delete(input) {
    const { serviceId, employeeId } = input;
    const error = isStringError(serviceId) || isStringError(employeeId);
    if (error) return Promise.reject(new Error(error));
    const model = this.getModel();
    const results = await model.findAll({
      where: {
        employeeId: employeeId,
        serviceId: serviceId,
      },
    });
    if (!results.length) return Promise.reject(new Error("Not found"));
    const serviceEmployee = results[0];
    await serviceEmployee.destroy();
    return Promise.resolve(true);
  }
}
