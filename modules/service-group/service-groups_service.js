import { pool } from "../../db/db.js";
import { Service, ServiceGroup } from "../../db/model_registry.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import { deleteFile } from "../../helper/fileUpload.js";
import { BaseService } from "../core/base-service.js";
import { isServiceCatalogExisted } from "../service-catalog/service_catalog_service.js";
import { deleteService } from "../service/service_service.js";
import { v4 as uuidv4 } from "uuid";

export class ServiceGroupService extends BaseService {
  async getByServiceCatalogId(serviceCatalogId) {
    try {
      const model = this.getModel();
      const sg = (
        await model.findAll({ where: { serviceCatalogId: serviceCatalogId } })
      ).map((sg) => sg.get({ plain: true }));
      return sg;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getServiceGroup(id) {
    try {
      const model = this.getModel();
      const serviceGroup = await model.findByPk(id);
      return serviceGroup;
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function getServiceGroupsByServiceCatalogId(serviceCatalogId) {
  try {
    const error = isStringError(serviceCatalogId, "serviceCatalogId");
    if (error) throw error;

    const [serviceGroups] = await pool.execute(
      "SELECT * FROM serviceGroup WHERE serviceCatalogId = ?",
      [serviceCatalogId],
    );
    return serviceGroups;
  } catch (err) {
    throw new Error(err);
  }
}

export async function isServiceGroupExisted(id) {
  try {
    const [serviceGroups] = await pool.execute(
      "SELECT * FROM serviceGroup WHERE id = ?",
      [id],
    );
    return serviceGroups?.length > 0;
  } catch (err) {
    throw new Error(err);
  }
}

export async function getServiceGroup(id) {
  try {
    const serviceGroup = await ServiceGroup.findByPk(id);
    return serviceGroup;
  } catch (err) {
    throw new Error(err);
  }
}

export async function changeServiceGroupImage(id, filename) {
  try {
    const serviceGroup = await ServiceGroup.findByPk(id);
    if (!serviceGroup) return false;

    const oldFilename = serviceGroup.image;
    if (oldFilename) deleteFile(oldFilename);

    serviceGroup.image = filename;
    await serviceGroup.save();

    return true;
  } catch (err) {
    throw new Error(err);
  }
}

export async function createServicegroup(input) {
  let { id, name, description, image, createdBy, serviceCatalogId } = input;
  try {
    let error;
    error =
      isStringError(name, "name") ||
      isStringError(createdBy, "createdBy") ||
      isStringError(serviceCatalogId, "serviceCatalogId");
    if (error) throw new Error(err);

    if (!(await isServiceCatalogExisted(serviceCatalogId)))
      throw new Error("Can't find service catalog");

    // Get the count of existing rows in serviceGroup table for the specific serviceCatalogId
    const [countResult] = await pool.execute(
      "SELECT COUNT(*) as count FROM serviceGroup WHERE serviceCatalogId = ?",
      [serviceCatalogId],
    );
    const sortOrder = countResult[0].count;

    // Precheck for existing id
    while (true) {
      const existed = await ServiceGroup.findByPk(id);
      if (!existed) break;

      id = uuidv4();
    }

    const [insertedRow] = await pool.execute(
      `INSERT INTO serviceGroup (id, name, description, image, sortOrder, createdBy, serviceCatalogId) VALUES(?, ?, ?, ?, ?, ?, ?)`,
      [id, name, description, image, sortOrder, createdBy, serviceCatalogId],
    );

    const sg = await ServiceGroup.findByPk(id);
    return sg ?? insertedRow.affectedRows === 1;
  } catch (err) {
    throw new Error(err);
  }
}

export async function updateServiceGroup(input) {
  const { id, name, description, sortOrder } = input;
  try {
    const error =
      isStringError(id, "id") ||
      isStringError(name, "name") ||
      isPositiveNumberError(sortOrder, "sortOrder");
    if (error) throw error;

    if (!(await isServiceGroupExisted(id)))
      throw new Error("Can't find service group");

    const [insertedRow] = await pool.execute(
      `UPDATE serviceGroup SET name = ?, description = ?, sortOrder = ? WHERE id = ?`,
      [name, description, sortOrder, id],
    );

    return insertedRow.affectedRows === 1;
  } catch (err) {
    throw new Error(err);
  }
}

export async function deleteServiceGroup(id) {
  try {
    if (!(await isServiceGroupExisted(id)))
      throw new Error("Can't find service group");

    // Delete its services
    const services = await Service.findAll({
      where: {
        serviceGroupId: id,
      },
    });
    await Promise.all(
      services.map((s) => {
        const sId = s.id;
        return deleteService(sId);
      }),
    );
    const serviceGroup = await ServiceGroup.findByPk(id);
    if (!serviceGroup) return false;

    if (serviceGroup.image?.length) deleteFile(serviceGroup.image);
    await serviceGroup.destroy();

    return true;
  } catch (err) {
    throw new Error(err);
  }
}
