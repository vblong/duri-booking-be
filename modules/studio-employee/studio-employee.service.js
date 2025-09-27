import { Op } from "sequelize";
import { models, StudioEmployee, User } from "../../db/model_registry.js";
import { BaseService } from "../core/base-service.js";
import { SERVICE_MODEL_TOKEN } from "../core/service-token.js";

export class StudioEmployeeService extends BaseService {
  async getByStudioId(studioId) {
    try {
      const model = this.getModel();
      const userModel = models[SERVICE_MODEL_TOKEN.USER];
      const relationships = await model.findAll({
        where: { studioId: studioId },
      });
      const employeeIds = relationships.map((se) => se.employeeId);
      let employees = await userModel.findAll({
        where: {
          id: {
            [Op.in]: employeeIds,
          },
        },
      });
      employees = employees.map((e) => {
        const re = relationships.find((r) => r.employeeId === e.id);
        return {
          ...e.get({ plain: true }),
          relationShip: re?.get({ plain: true }) ?? {},
        };
      });
      return Promise.resolve(employees);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }
}

// DEPRECATED THIS
export async function getEmployees(studioId) {
  try {
    const relationships = await StudioEmployee.findAll({
      where: { studioId: studioId },
    });
    const employeeIds = relationships.map((se) => se.employeeId);
    let employees = await User.findAll({
      where: {
        id: {
          [Op.in]: employeeIds,
        },
      },
    });

    employees = employees.map((e) => {
      const re = relationships.find((r) => r.employeeId === e.id);
      return {
        ...e.get({ plain: true }),
        relationShip: re,
      };
    });
    return Promise.resolve(employees);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function canManageStudio(employeeId, studioId) {
  try {
    const relationship = await StudioEmployee.findAll({
      where: {
        studioId: studioId,
        employeeId: employeeId,
      },
    });
    if (relationship.length) return Promise.resolve(true);
    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isEmployeeInStudio(employeeId, studioId) {
  try {
    const relationship = await StudioEmployee.findAll({
      where: {
        studioId: studioId,
        employeeId: employeeId,
      },
    });
    if (relationship.length) return Promise.resolve(true);
    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function insertEmployee(employeeId, studioId) {
  try {
    if (await isEmployeeInStudio(employeeId, studioId))
      return Promise.reject(new Error("Already assigned"));

    const newRelationShip = await StudioEmployee.create({
      employeeId: employeeId,
      studioId: studioId,
    });
    return Promise.resolve(newRelationShip);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function removeEmployee(employeeId, studioId) {
  try {
    const relationShip = await StudioEmployee.findAll({
      where: {
        studioId: studioId,
        employeeId: employeeId,
      },
    });
    if (!relationShip) return Promise.reject(new Error("Not existed"));
    await relationShip.destroy();
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function deleteRelationship(id) {
  try {
    await StudioEmployee.destroy({
      where: {
        id: id,
      },
    });
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
