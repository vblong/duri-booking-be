import { Op } from "sequelize";
import { StudioEmployee } from "../../../../db/model_registry.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../../../helper/endpoint_validator.js";
import { diManager, diManagerV2 } from "../../../../main.js";
import {
  DiToken,
  SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { ServiceExtraEmployee } from "./service-extra-employee.model.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { ServiceExtra } from "../../service/service-extra/service_extra_model.js";

export class ServiceExtraEmployeeService {
  async getByServiceExtraId(serviceExtraId: string) {
    try {
      const se = (
        await ServiceExtraEmployee.findAll({
          where: { serviceExtraId: serviceExtraId },
        })
      ).map((e) => e.get({ plain: true }));
      return se;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByStudioId(studioId: string) {
    const employees = await (StudioEmployee as any).findAll({
      where: {
        studioId: studioId,
      },
    });
    const employeeIds = employees.map(
      (e: any) => e.get({ plain: true }).employeeId,
    );
    const serviceExtraEmployees = await ServiceExtraEmployee.findAll({
      where: {
        employeeId: {
          [Op.in]: employeeIds,
        },
      },
    });
    return serviceExtraEmployees;
  }

  async getByStudioEmployee(studioId: string, employeeId: string) {
    try {
      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
      const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
        employeeId,
        studioId,
      );
      if (!employeeInStudio)
        throw new Error("Employee not belong to the studio");

      const allServiceExtraEmployeesOfStudio = (
        await this.getByStudioId(studioId)
      ).map((e) => e.get({ plain: true }));
      const filteredByEmployeeId = allServiceExtraEmployeesOfStudio.filter(
        (e) => e.employeeId === employeeId,
      );
      return filteredByEmployeeId;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByServiceExtrasEmployees(
    serviceExtraIds: string[],
    employeeIds: string[],
  ) {
    try {
      return (
        await ServiceExtraEmployee.findAll({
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
    } catch (err: any) {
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
  async multiUpdate(input: any) {
    try {
      const { studioId, changedServices } = input;
      const serviceExtraService = diManagerV2.get(DiToken.SERVICE_EXTRA);

      // Check if service belongs to the studio
      for (const see of changedServices) {
        const { serviceExtraId } = see;
        const studio =
          await serviceExtraService.getStudioOfServiceExtra(serviceExtraId);
        if (studio?.id !== studioId)
          throw new Error(`Service ${serviceExtraId} not belong to the studio`);
      }

      // Perform the update
      await Promise.all(
        changedServices.map(async (see: any) => {
          const { employeeId, serviceExtraId, price, durationInMinutes } = see;

          const entry = await ServiceExtraEmployee.findOne({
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
        }),
      );
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async create(input: any) {
    const { studioId, serviceExtraId, employeeId, durationInMinutes, price } =
      input;
    const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
    const error =
      isStringError(studioId, "studioId") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(serviceExtraId, "serviceExtraId") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
      isPositiveNumberError(price, "price");
    if (error) throw error;
    const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
      employeeId,
      studioId,
    );
    if (!employeeInStudio) throw newError(ErrorEnum.NotFound);
    const serviceExtra = await ServiceExtra.findByPk(serviceExtraId);
    if (!serviceExtra) throw newError(ErrorEnum.NotFound);

    const serviceExtraEmployee = await ServiceExtraEmployee.create(input);
    return serviceExtraEmployee;
  }

  async update(input: any) {
    const { serviceExtraId, employeeId, durationInMinutes, price } = input;
    const results = await ServiceExtraEmployee.findAll({
      where: {
        employeeId: employeeId,
        serviceExtraId: serviceExtraId,
      },
    });
    if (!results.length) throw newError(ErrorEnum.NotFound);
    const serviceExtraEmployee = results[0];
    if (!serviceExtraEmployee) throw newError(ErrorEnum.NotFound);
    serviceExtraEmployee.durationInMinutes = durationInMinutes;
    serviceExtraEmployee.price = price;
    await serviceExtraEmployee.save();
    return serviceExtraEmployee;
  }

  async delete(input: any, checkExistence = true) {
    const { serviceExtraId, employeeId } = input;
    const error = isStringError(serviceExtraId) || isStringError(employeeId);
    if (error) throw error;
    const results = await ServiceExtraEmployee.findAll({
      where: {
        employeeId: employeeId,
        serviceExtraId: serviceExtraId,
      },
    });
    if (!results.length && checkExistence) throw new Error("Not found");
    const serviceExtraEmployee = results[0];
    if (!serviceExtraEmployee) throw newError(ErrorEnum.NotFound);
    await serviceExtraEmployee.destroy();
    return true;
  }
}
