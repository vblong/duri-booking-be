import { Op } from "sequelize";
import { Studio } from "../../db/model_registry.js";
import { diManager } from "../../main.js";
import { BaseService } from "../core/base-service.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export class StudioService extends BaseService {
  async getMyStudios(employeeId) {
    try {
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const relationships = (
        await studioEmployeeService.getByEmployeeId(employeeId)
      ).map((e) => e.get({ plain: true }));
      const workAtStudioIds = relationships.map((e) => e.studioId);
      const model = this.getModel();
      const studios = await model.findAll({
        where: {
          id: {
            [Op.in]: workAtStudioIds,
          },
        },
      });
      return Promise.resolve(studios);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async getById(id) {
    try {
      const model = this.getModel();
      const studio = await model.findByPk(id);
      return studio;
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function canAccountEditStudio(accountId, studioId) {
  try {
    const studio = await Studio.findByPk(studioId);
    if (!studio) return Promise.resolve(false);
    return Promise.resolve(studio.createdBy === accountId);
  } catch (error) {
    return Promise.reject(new Error(error));
  }
}
