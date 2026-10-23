import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { StudioSetting } from "./studio-settings.model.js";

export class StudioSettingsService {
  async getByStudioId(studioId: string, publicOnly: boolean) {
    try {
      let settings;
      if (publicOnly)
        settings = await StudioSetting.findAll({
          where: { studioId, isPrivate: false },
          raw: true,
        });
      else
        settings = await StudioSetting.findAll({
          where: {
            studioId,
          },
          raw: true,
        });

      return settings;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async createUpdate(
    actorId: string,
    studioId: string,
    isPrivate: boolean,
    key: string,
    value: string,
  ) {
    try {
      let setting = await StudioSetting.findOne({
        where: { studioId, key },
      });
      if (setting) {
        setting.value = value;
        setting.isPrivate = isPrivate;
        setting.updatedBy = actorId;
        await setting.save();
      } else {
        setting = await StudioSetting.create({
          studioId,
          updatedBy: actorId,
          isPrivate,
          key,
          value,
        });
      }
      return setting;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(studioId: string, key: string) {
    try {
      let setting = await StudioSetting.findOne({
        where: { studioId, key },
      });
      if (setting) {
        await setting.destroy();
      }
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // async canManageStudio(actorId: string, studioId: string) {
  //   try {
  //     const studioEmployeeService = diManager.get(
  //       SERVICE_TOKEN.STUDIO_EMPLOYEE,
  //     );
  //     return await studioEmployeeService.canManageStudio(actorId, studioId);
  //   } catch (err: any) {
  //     throw new Error(err);
  //   }
  // }

  async getStudioSetting(studioId: string, key: string) {
    try {
      const setting = await StudioSetting.findOne({
        where: {
          studioId,
          key,
        },
      });
      return setting;
    } catch {
      return null;
    }
  }
}
