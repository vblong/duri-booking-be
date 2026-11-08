import { v4 as uuidv4 } from "uuid";
import {
  isPositiveNumberError,
  isStringError,
} from "../../../../helper/endpoint_validator.js";
import { deleteFile } from "../../../../helper/fileUpload.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { ServiceCatalogService } from "../service-catalog/service_catalog_service.js";
import { ServiceGroup } from "./service_group_model.js";
import { Service } from "../service/service_model.js";
import { ServiceService } from "../service/service_service.js";

export class ServiceGroupService {
  async getByServiceCatalogId(serviceCatalogId: string) {
    try {
      const sg = (
        await ServiceGroup.findAll({
          where: { serviceCatalogId: serviceCatalogId },
        })
      ).map((sg) => sg.get({ plain: true }));
      return sg;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getById(id: string) {
    try {
      const serviceGroup = await ServiceGroup.findByPk(id);
      return serviceGroup;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async create(input: {
    id: string;
    name: string;
    description: string;
    image: string;
    createdBy: string;
    serviceCatalogId: string;
  }) {
    let { id, name, description, image, createdBy, serviceCatalogId } = input;
    try {
      let error =
        isStringError(name, "name") ||
        isStringError(createdBy, "createdBy") ||
        isStringError(serviceCatalogId, "serviceCatalogId");
      if (error) throw error;

      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const sc = await scService.getById(serviceCatalogId);
      if (!sc) throw newError(ErrorEnum.NotFound);

      // Get the count of existing rows in serviceGroup table for the specific serviceCatalogId
      const sortOrder = await ServiceGroup.count({
        where: { serviceCatalogId },
      });

      // Precheck for existing id
      // TODO: this will lead to: an already uploaded image has an uuid, but then the actual entry has a different uuid, so the image when it's uploaded will not be used
      // and then it becomes trash in the server, while user thinks they uploaded an image but then there is no image at all
      // In practice, when we create a service group, let's not upload an image right away
      while (true) {
        const existed = await ServiceGroup.findByPk(id);
        if (!existed) break;
        id = uuidv4();
      }
      const sg = await ServiceGroup.create({
        id,
        name,
        description,
        image,
        sortOrder,
        createdBy,
        serviceCatalogId,
      });
      return sg;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(input: {
    id: string;
    name: string;
    description: string;
    sortOrder: number;
  }) {
    const { id, name, description, sortOrder } = input;
    try {
      const error =
        isStringError(id, "id") ||
        isStringError(name, "name") ||
        isPositiveNumberError(sortOrder, "sortOrder");
      if (error) throw error;

      const sg = await ServiceGroup.findByPk(id);
      if (!sg) throw newError(ErrorEnum.NotFound);

      sg.name = name;
      sg.description = description;
      sg.sortOrder = sortOrder;
      await sg.save();
      return sg;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async changeImage(id: string, filename: string) {
    try {
      const serviceGroup = await ServiceGroup.findByPk(id);
      if (!serviceGroup) throw newError(ErrorEnum.NotFound);

      const oldFilename = serviceGroup.image;
      if (oldFilename) await deleteFile(oldFilename);

      serviceGroup.image = filename;
      await serviceGroup.save();

      return serviceGroup;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: string) {
    try {
      const sg = await ServiceGroup.findByPk(id);
      if (!sg) throw newError(ErrorEnum.NotFound);

      // Delete its services
      const services = await Service.findAll({
        where: {
          serviceGroupId: id,
        },
      });
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      await Promise.all(services.map((s: any) => serviceService.delete(s.id)));

      if (sg.image?.length) await deleteFile(sg.image);
      await sg.destroy();

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
