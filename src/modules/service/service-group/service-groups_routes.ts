import express from "express";
import { v4 as uuidv4 } from "uuid";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
} from "../../../../helper/endpoint_helper.js";
import { normalizeImage, upload } from "../../../../helper/fileUpload.js";
import { ServiceGroupService } from "./service-groups_service.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";

export const serviceGroupRoutes = express.Router();

// get all by serviceCatalogId
serviceGroupRoutes.get(
  "/studio/:studioId/service-groups",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { serviceCatalogId } = req.query;
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const serviceGroups =
        await sgService.getByServiceCatalogId(serviceCatalogId);
      return res.json(serviceGroups);
    } catch (err: any) {
      return res.status(500).json(err.message);
    }
  },
);

// get by id
serviceGroupRoutes.get(
  "/studio/:studioId/service-groups/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const serviceGroup = await sgService.getById(id);
      return res.json(serviceGroup);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
serviceGroupRoutes.post(
  "/studio/:studioId/service-groups",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  upload.single("image"),
  async (req: any, res) => {
    try {
      const input = {
        ...req.body,
        id: req.fileUuid ?? uuidv4(),
        image: req?.file?.filename ?? null,
        createdBy: req.user.id,
      };
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const sg = await sgService.create(input);
      return res.json(sg);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update/
serviceGroupRoutes.put(
  "/studio/:studioId/service-groups/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const input = { ...req.body, id: id };
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const sg = await sgService.update(input);
      return res.json(sg);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update image
serviceGroupRoutes.put(
  "/studio/:studioId/service-groups/:id/image",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  upload.single("image"),
  normalizeImage,
  async (req: any, res) => {
    try {
      const { id } = req.params;
      if (!req?.file?.filename)
        return endpointBadRequest(res, "File must be provided");

      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const result = await sgService.changeImage(id, req?.file?.filename);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete
serviceGroupRoutes.delete(
  "/studio/:studioId/service-groups/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const sgService: ServiceGroupService = diManagerV2.get(
        DiToken.SERVICE_GROUP,
      );
      const result = await sgService.delete(id);
      return endpointBoolean(res, result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
