import express from "express";
import { v4 as uuidv4 } from "uuid";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
} from "../../helper/endpoint_helper.js";
import { normalizeImage, upload } from "../../helper/fileUpload.js";
import {
  changeServiceGroupImage,
  createServicegroup,
  deleteServiceGroup,
  getServiceGroup,
  getServiceGroupsByServiceCatalogId,
  updateServiceGroup,
} from "./service-groups_service.js";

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
router.get(
  "/service-groups/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const serviceGroup = await getServiceGroup(id);
      return res.json(serviceGroup);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// create
router.post(
  "/service-groups",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  upload.single("image"),
  async (req, res) => {
    const input = {
      ...req.body,
      id: req.fileUuid ?? uuidv4(),
      image: req?.file?.filename ?? null,
      createdBy: req.user.id,
    };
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

// update image
router.post(
  "/service-groups-image/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  upload.single("image"),
  normalizeImage,
  async (req, res) => {
    try {
      const { id } = req.params;
      if (!req?.file?.filename)
        return endpointBadRequest(res, "File must be provided");

      const result = await changeServiceGroupImage(id, req?.file?.filename);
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
