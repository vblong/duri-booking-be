import { Op } from "sequelize";
import { models, StudioEmployee } from "../../db/model_registry.js";
import { isStringError } from "../../helper/endpoint_validator.js";
import { BaseService } from "../core/base-service.js";
import { SERVICE_MODEL_TOKEN } from "../core/service-token.js";

export class StudioEmployeeService extends BaseService {
  async getById(id) {
    try {
      const model = this.getModel();
      const relationships = await model.findByPk(id);
      return Promise.resolve(relationships);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async getByStudioEmployee(studioId, employeeId) {
    try {
      const model = this.getModel();
      const relationship = await model.findOne({
        where: {
          employeeId: employeeId,
          studioId: studioId,
        },
      });
      return Promise.resolve(relationship);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async getByEmployeeId(employeeId) {
    try {
      const model = this.getModel();
      const relationships = await model.findAll({
        where: { employeeId: employeeId },
      });
      return Promise.resolve(relationships);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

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

  async canManageStudio(employeeId, studioId) {
    try {
      const relationships = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });

      if (relationships.length) {
        const res = relationships[0];
        return Promise.resolve(["owner", "manager"].includes(res.role));
      }
      return Promise.resolve(false);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async isEmployeeInStudio(employeeId, studioId) {
    try {
      const relationship = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      return Promise.resolve(relationship.length);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async insertEmployee(employeeId, studioId, alias, description) {
    try {
      if (await this.isEmployeeInStudio(employeeId, studioId))
        throw new Error("Already assigned");

      const newRelationShip = await StudioEmployee.create({
        employeeId: employeeId,
        studioId: studioId,
        alias: alias ?? null,
        description: description ?? null,
      });
      return newRelationShip;
    } catch (err) {
      throw new Error(err);
    }
  }

  async removeEmployee(employeeId, studioId, actorId) {
    try {
      const relationShip = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });

      if (!relationShip) return Promise.reject(new Error("Not existed"));

      if (relationShip.role === "owner")
        return Promise.reject(new Error("Can't remove owner"));

      const actorRelationship = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: actorId,
        },
      });

      if (
        actorRelationship.role === "manager" &&
        relationShip.role === "manager"
      )
        return Promise.reject(new Error("Can't remove manager by a manager"));

      await relationShip.destroy();
      return Promise.resolve(true);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async updateRelationship(input) {
    try {
      const { studioId, employeeId, role, actorId, alias, description } = input;
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(employeeId, "employeeId") ||
        isStringError(role, "role");
      if (error) throw new Error(error);
      const model = this.getModel();
      const relationshipToUpdate = await model.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      if (!relationshipToUpdate) throw new Error("Not found");

      // Remove "owner" role is not possible
      if (relationshipToUpdate.role === "owner")
        throw new Error("Can't change owner");

      // Change role to employee
      // Owner can change to employee
      // Manager can change to employee
      if (role === "employee") {
        relationshipToUpdate.role = "employee";
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }

      // Change role to manager
      // Owner can change to manager
      if (role === "manager") {
        const actorRelationship = await model.findOne({
          where: {
            studioId: studioId,
            employeeId: actorId,
          },
        });
        if (actorRelationship.role !== "owner")
          throw new Error("Only owner can promote manager");
        relationshipToUpdate.role = "manager";
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }

      throw new Error(`Can't change role to ${role}`);
    } catch (err) {
      throw new Error(err);
    }
  }
}

// DEPRECATED THIS

export async function deleteRelationship(id) {
  try {
    await StudioEmployee.destroy({
      where: {
        id: id,
      },
    });
    return true;
  } catch (err) {
    throw new Error(err);
  }
}
