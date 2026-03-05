import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import { Resource } from "./resource.model.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";

export const resourceRoutes = express.Router();

// get by studioid
resourceRoutes.get(
  "/resource/:studioId",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId } = req.params;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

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
  "/resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, name, quantity } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const newResource = await Resource.create({ studioId, name, quantity });
      return res.json(newResource);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update
resourceRoutes.put(
  "/resource/:studioId/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, resourceId } = req.params;
      const { name, quantity } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const resource = await Resource.findByPk(resourceId);
      if (!resource) return endpointBadRequest(res, "Resource not found");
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
  "/resource/:studioId/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, resourceId } = req.params;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const resource = await Resource.findByPk(resourceId);
      if (!resource) return endpointBadRequest(res, "Resource not found");
      await resource.destroy();
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
