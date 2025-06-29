import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  createServiceCatalog,
  deleteServiceCatalog,
  getServiceCatalogsById,
  getServiceCatalogsByStudioId,
  updateServiceCatalog,
} from "./service_catalog_service.js";
import {
  endpointBadRequest,
  endpointError,
} from "../../helper/endpoint_helper.js";

export const router = express.Router();

// Get all
router.get(
  "/service-catalogs",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    const { studioId } = req.query;
    const serviceCatalogs = await getServiceCatalogsByStudioId(studioId);
    if (!serviceCatalogs) {
      res.status(403).json({ error: "Can't find service catalogs" });
      return;
    }
    if (serviceCatalogs) res.json(serviceCatalogs);
  }
);

// get by id
router.get(
  "/service-catalogs/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    const { id } = req.params;
    const serviceCatalogs = await getServiceCatalogsById(id);
    if (!serviceCatalogs) {
      res.status(403).json({ error: "Can't find service catalogs" });
      return;
    }
    if (serviceCatalogs) res.json(serviceCatalogs);
  }
);

// create
router.post(
  "/service-catalogs",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const input = { ...req.body, createdBy: req.user.id };
      const result = await createServiceCatalog(input);
      if (!result) return endpointBadRequest(res, "Cannot create");
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// update
router.put(
  "/service-catalogs/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    const { id } = req.params;
    try {
      const input = { ...req.body, id: id };
      const result = await updateServiceCatalog(input);

      if (!result) return endpointBadRequest(res, "Cannot update");
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// delete
router.delete(
  "/service-catalogs/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    const { id } = req.params;
    const result = await deleteServiceCatalog(id);
    if (result instanceof Error) {
      res.status(403).json({ message: result.message });
      return;
    }
    res.status(200).json({ message: "success" });
  }
);
