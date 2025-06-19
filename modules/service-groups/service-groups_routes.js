import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  createServicegroup,
  deleteServiceGroup,
  getServiceGroupsByServiceCatalogId,
  updateServiceGroup,
} from "./service-groups_service.js";
import {
  endpointBoolean,
  endpointError,
} from "../../helper/endpoint_helper.js";

export const router = express.Router();

// get All
router.get(
  "/service-groups",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { serviceCatalogId } = req.query;
      const serviceGroups = await getServiceGroupsByServiceCatalogId(
        serviceCatalogId
      );
      if (!serviceGroups)
        return res.status(403).json({ error: "Can't find service group" });
      return res.json(serviceGroups);
    } catch (err) {
      return res.status(500).json(err.message);
    }
  }
);

// get by id

// create
router.post(
  "/service-groups",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    const input = { ...req.body, createdBy: req.user.id };
    try {
      const result = await createServicegroup(input);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// update/
router.put(
  "/service-groups/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const input = { ...req.body, id: id };
      const result = await updateServiceGroup(input);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// delete
router.delete(
  "/service-groups/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const result = await deleteServiceGroup(id);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
