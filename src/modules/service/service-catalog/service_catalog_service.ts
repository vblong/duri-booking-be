import { deleteFile } from "../../../../helper/fileUpload.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { ServiceCatalog } from "./service_catalog_model.js";
import { uuid } from "../../../../helper/uuid_helper.js";
import { ServiceGroup } from "../service-group/service_group_model.js";
import { ServiceGroupService } from "../service-group/service-groups_service.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";

export class ServiceCatalogService {
  async getByStudioId(studioId: string) {
    try {
      const sc = (
        await ServiceCatalog.findAll({ where: { studioId: studioId } })
      ).map((sc) => sc.get({ plain: true }));
      return sc;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getById(id: string) {
    try {
      return await ServiceCatalog.findByPk(id);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async create(input: any) {
    const { name, image, studioId, createdBy } = input;
    try {
      // Get the count of existing rows in serviceCatalog table
      const counts = await ServiceCatalog.count({
        where: {
          studioId,
        },
      });

      const sortOrder = counts;

      const sc = await ServiceCatalog.create({
        id: uuid(),
        name,
        image,
        sortOrder,
        createdBy,
        studioId,
      });
      return sc;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(input: any) {
    const { id, name, image, sortOrder } = input;
    try {
      const sc = await ServiceCatalog.findByPk(id);
      if (!sc) throw newError(ErrorEnum.NotFound);
      sc.name = name;
      sc.image = image;
      sc.sortOrder = sortOrder;
      await sc.save();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: string) {
    try {
      const sc = await ServiceCatalog.findByPk(id);

      if (!sc) throw newError(ErrorEnum.NotFound);

      // Delete its service group
      const serviceGroups = await ServiceGroup.findAll({
        where: {
          serviceCatalogId: id,
        },
      });
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      await Promise.all(
        serviceGroups.map((sg: any) => {
          const sgId = sg.id;
          return sgService.delete(sgId);
        }),
      );
      const serviceCatalog = await ServiceCatalog.findByPk(id);
      if (!serviceCatalog) return false;
      if (serviceCatalog.image?.length) await deleteFile(serviceCatalog.image);
      await serviceCatalog.destroy();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
