import { pool } from "../../db/db.js";
import { ServiceCatalog, ServiceGroup } from "../../db/model_registry.js";
import { deleteFile } from "../../helper/fileUpload.js";
import { BaseService } from "../core/base-service.js";
import { deleteServiceGroup } from "../service-group/service-groups_service.js";

export class ServiceCatalogService extends BaseService {
  async getByStudioId(studioId) {
    try {
      const model = this.getModel();
      const sc = (await model.findAll({ where: { studioId: studioId } })).map(
        (sc) => sc.get({ plain: true })
      );
      return sc;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getById(id) {
    try {
      const model = this.getModel();
      const sc = await model.findByPk(id);
      return sc;
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function getServiceCatalogsByUserId(userId) {
  try {
    const [serviceCatalogs] = await pool.execute(
      "SELECT * FROM serviceCatalog WHERE createdBy = ?",
      [userId]
    );
    return Promise.resolve(serviceCatalogs);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getServiceCatalogsByStudioId(studioId) {
  try {
    const [serviceCatalogs] = await pool.execute(
      "SELECT * FROM serviceCatalog WHERE studioId = ?",
      [studioId]
    );
    return Promise.resolve(serviceCatalogs);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getServiceCatalogsById(id) {
  try {
    const [serviceCatalogs] = await pool.execute(
      "SELECT * FROM serviceCatalog WHERE id = ?",
      [id]
    );
    return Promise.resolve(serviceCatalogs);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isServiceCatalogExisted(id) {
  try {
    const [serviceCatalogs] = await pool.execute(
      "SELECT * FROM serviceCatalog WHERE id = ?",
      [id]
    );
    return Promise.resolve(serviceCatalogs?.length > 0);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function createServiceCatalog(input) {
  const { name, image, studioId, createdBy } = input;
  try {
    // Get the count of existing rows in serviceCatalog table
    const [countResult] = await pool.execute(
      "SELECT COUNT(*) as count FROM serviceCatalog"
    );
    const sortOrder = countResult[0].count;

    const [insertedRow] = await pool.execute(
      `INSERT INTO serviceCatalog (id, name, image, sortOrder, createdBy, studioId)
      VALUES(UUID(), ?, ?, ?, ?, ?)
      `,
      [name, image, sortOrder, createdBy, studioId]
    );
    if (insertedRow.affectedRows === 1) return Promise.resolve(true);
    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function updateServiceCatalog(input) {
  const { id, name, image, sortOrder } = input;
  try {
    const [insertedRow] = await pool.execute(
      `UPDATE serviceCatalog SET name = ?, image = ?, sortOrder = ? WHERE id = ?`,
      [name, image, sortOrder, id]
    );
    if (insertedRow.affectedRows === 1) return Promise.resolve(true);
    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function deleteServiceCatalog(id) {
  try {
    if (!(await isServiceCatalogExisted(id)))
      return Promise.reject(new Error("Can't find service catalog"));

    const serviceGroups = await ServiceGroup.findAll({
      where: {
        serviceCatalogId: id,
      },
    });
    await Promise.all(
      serviceGroups.map((sg) => {
        const sgId = sg.id;
        return deleteServiceGroup(sgId);
      })
    );
    const serviceCatalog = await ServiceCatalog.findByPk(id);
    if (!serviceCatalog) return Promise.resolve(false);
    if (serviceCatalog.image?.length) deleteFile(serviceCatalog.image);
    await serviceCatalog.destroy();
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
