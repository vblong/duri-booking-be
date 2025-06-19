import { pool } from "../../db/db.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import { isServiceCatalogExisted } from "../service-catalogs/service_catalog_service.js";

export async function getServiceGroupsByServiceCatalogId(serviceCatalogId) {
  try {
    const error = isStringError(serviceCatalogId, "serviceCatalogId");
    if (error) return Promise.reject(error);

    const [serviceGroups] = await pool.execute(
      "SELECT * FROM serviceGroup WHERE serviceCatalogId = ?",
      [serviceCatalogId]
    );
    return Promise.resolve(serviceGroups);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isServiceGroupExisted(id) {
  try {
    const [serviceGroups] = await pool.execute(
      "SELECT * FROM serviceGroup WHERE id = ?",
      [id]
    );
    return Promise.resolve(serviceGroups?.length > 0);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function createServicegroup(input) {
  const { name, description, image, sortOrder, createdBy, serviceCatalogId } =
    input;
  try {
    let error;
    error =
      isStringError(name, "name") ||
      isStringError(description, "description") ||
      isPositiveNumberError(sortOrder, "sortOrder") ||
      isStringError(createdBy, "createdBy") ||
      isStringError(serviceCatalogId, "serviceCatalogId");
    if (error) return Promise.reject(error);

    if (!(await isServiceCatalogExisted(serviceCatalogId)))
      return Promise.reject(new Error("Can't find service catalog"));

    const [insertedRow] = await pool.execute(
      `INSERT INTO serviceGroup (id, name, description, image, sortOrder, createdBy, serviceCatalogId) VALUES(UUID(), ?, ?, ?, ?, ?, ?)`,
      [name, description, image, sortOrder, createdBy, serviceCatalogId]
    );
    if (insertedRow.affectedRows === 1) return Promise.resolve(true);
    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function updateServiceGroup(input) {
  const { id, name, description, image, sortOrder } = input;
  try {
    const error =
      isStringError(id, "id") ||
      isStringError(name, "name") ||
      isStringError(description, "description") ||
      isStringError(image, "image") ||
      isPositiveNumberError(sortOrder, "sortOrder");
    if (error) return Promise.reject(error);

    if (!(await isServiceGroupExisted(id)))
      return Promise.reject(new Error("Can't find service group"));

    const [insertedRow] = await pool.execute(
      `UPDATE serviceGroup SET name = ?, description = ?, image = ?, sortOrder = ? WHERE id = ?`,
      [name, image, description, sortOrder, id]
    );

    if (insertedRow.affectedRows === 1) return Promise.resolve(true);

    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function deleteServiceGroup(id) {
  try {
    if (!(await isServiceGroupExisted(id)))
      return Promise.reject(new Error("Can't find service group"));

    const [insertedRow] = await pool.execute(
      `DELETE FROM serviceGroup WHERE id = ?`,
      [id]
    );
    if (insertedRow.affectedRows === 1) return Promise.resolve(true);
    return Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
