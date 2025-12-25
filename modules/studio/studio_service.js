import { Op } from "sequelize";
import { Studio } from "../../db/model_registry.js";
import { diManager, getRoutes } from "../../main.js";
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
      return studios;
    } catch (err) {
      throw new Error(err);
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

  async getByHandle(handle) {
    try {
      const model = this.getModel();
      const studio = await model.findOne({
        where: { handle },
      });
      return studio;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByIdHandle(input) {
    try {
      const model = this.getModel();
      let studio = await model.findOne({ where: { id: input } });
      if (studio) return studio;
      studio = await model.findOne({ where: { handle: input } });
      if (studio) return studio;
      throw new Error("Not found");
    } catch (err) {
      throw new Error(err);
    }
  }

  async isHandleAllow(input) {
    try {
      const allRoutes = getRoutes();
      const reservedWords = new Set();

      allRoutes.forEach((route) => {
        const firstSegment = route.path.split("/")[1];
        if (firstSegment) reservedWords.add(firstSegment);
      });
      return reservedWords.has(input);
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function canAccountEditStudio(accountId, studioId) {
  try {
    const studio = await Studio.findByPk(studioId);
    if (!studio) return false;
    return studio.createdBy === accountId;
  } catch (error) {
    throw new Error(error);
  }
}
