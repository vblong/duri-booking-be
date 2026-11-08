import { Op } from "sequelize";
import {
  isPositiveNumberError,
  isStringError,
} from "../../../../helper/endpoint_validator.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { Service } from "../../service/service/service_model.js";
import { ServiceService } from "../../service/service/service_service.js";
import { StudioEmployee } from "../studio-employee/studio-employee.model.js";
import { ServiceEmployee } from "./service-employee.model.js";

export class ServiceEmployeeService {
  async getByServiceId(serviceId: string) {
    try {
      const se = (
        await ServiceEmployee.findAll({ where: { serviceId: serviceId } })
      ).map((e) => e.get({ plain: true }));
      return se;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByStudioId(studioId: string) {
    try {
      const employees = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
        },
      });
      const employeeIds = employees.map(
        (e) => e.get({ plain: true }).employeeId,
      );
      const serviceEmployees = await ServiceEmployee.findAll({
        where: {
          employeeId: {
            [Op.in]: employeeIds,
          },
        },
      });
      return serviceEmployees;
    } catch (err: any) {
      throw new Error(err);
    }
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

      const allServiceEmployeesOfStudio = (
        await this.getByStudioId(studioId)
      ).map((e) => e.get({ plain: true }));
      const filteredByEmployeeId = allServiceEmployeesOfStudio.filter(
        (e) => e.employeeId === employeeId,
      );
      return filteredByEmployeeId;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByServicesEmployees(serviceIds: string[], employeeIds: string[]) {
    try {
      return (
        await ServiceEmployee.findAll({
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
    } catch (err: any) {
      throw new Error(err);
    }
  }

  /**
   *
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
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      // Check if service is belonged to the studio
      for (const se of changedServices) {
        const { serviceId } = se;
        const studio = await serviceService.getStudioOfService(serviceId);
        if (studio?.id !== studioId)
          throw new Error(`Service ${serviceId} not belong to studio`);
      }

      // Perform the update
      await Promise.all(
        changedServices.map(async (se: any) => {
          const { employeeId, serviceId, price, durationInMinutes } = se;
          const entry = await ServiceEmployee.findOne({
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
        }),
      );
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async create(input: any) {
    const { studioId, serviceId, employeeId, durationInMinutes, price } = input;
    const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
    const error: Error | null =
      isStringError(studioId, "studioId") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(serviceId, "serviceId") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
      isPositiveNumberError(price, "price");
    if (error) throw error;
    const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
      employeeId,
      studioId,
    );
    if (!employeeInStudio) throw newError(ErrorEnum.NotFound);
    const service = await Service.findByPk(serviceId);
    if (!service) throw newError(ErrorEnum.NotFound);

    const serviceEmployee = await ServiceEmployee.create(input);
    return serviceEmployee;
  }

  async update(input: any) {
    const { serviceId, employeeId, durationInMinutes, price } = input;
    const results = await ServiceEmployee.findAll({
      where: {
        employeeId: employeeId,
        serviceId: serviceId,
      },
    });
    if (!results.length) throw newError(ErrorEnum.NotFound);
    const serviceEmployee = results[0];
    if (!serviceEmployee) throw newError(ErrorEnum.NotFound);
    serviceEmployee.durationInMinutes = durationInMinutes;
    serviceEmployee.price = price;
    await serviceEmployee.save();
    return serviceEmployee;
  }

  async delete(input: any, checkExistence = true) {
    const { serviceId, employeeId } = input;
    const error: Error | null =
      isStringError(serviceId) || isStringError(employeeId);
    if (error) throw error;

    const results = await ServiceEmployee.findAll({
      where: {
        employeeId: employeeId,
        serviceId: serviceId,
      },
    });
    if (!results.length && checkExistence) throw newError(ErrorEnum.NotFound);
    const serviceEmployee = results[0];
    if (!serviceEmployee) throw newError(ErrorEnum.NotFound);
    await serviceEmployee.destroy();
    return true;
  }
}
