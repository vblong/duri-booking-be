import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";
import { Resource } from "./resource.model.js";

export const resourceRoutes = express.Router();

// get by studioid
resourceRoutes.get(
  "/studio/:studioId/resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.RESOURCE_READ]),
  async (req: any, res) => {
    try {
      const { studioId } = req.params;
      const resources = await Resource.findAll({
        where: { studioId },
      });
      return res.json(resources);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
resourceRoutes.post(
  "/studio/:studioId/resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.RESOURCE_MANAGE]),
  async (req: any, res) => {
    try {
      const { studioId, name, quantity } = req.body;
      const newResource = await Resource.create({ studioId, name, quantity });
      return res.json(newResource);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update
resourceRoutes.put(
  "/studio/:studioId/resource/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.RESOURCE_MANAGE]),
  async (req: any, res) => {
    try {
      const { resourceId } = req.params;
      const { name, quantity } = req.body;

      const resource = await Resource.findByPk(resourceId);
      if (!resource) return endpointBadRequest(res, ErrorEnum.NotFound);
      resource.name = name;
      resource.quantity = quantity;
      await resource.save();
      return res.json(resource);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete
resourceRoutes.delete(
  "/studio/:studioId/resource/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.RESOURCE_MANAGE]),
  async (req: any, res) => {
    try {
      const { resourceId } = req.params;
      const resource = await Resource.findByPk(resourceId);
      if (!resource) return endpointBadRequest(res, "Resource not found");
      await resource.destroy();
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
