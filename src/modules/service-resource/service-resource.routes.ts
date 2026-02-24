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
import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { ServiceResource } from "./service-resource.model.js";
import { Resource } from "../resource/resource.model.js";

export const serviceResourceRoutes = express.Router();

// get by studio serviceid
serviceResourceRoutes.get(
  "/service-resource/:studioId/:serviceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, serviceId } = req.params;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const serviceResources = await ServiceResource.findAll({
        where: {
          serviceId,
        },
      });
      return res.json(serviceResources);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// get by studio resourceId
serviceResourceRoutes.get(
  "/service-resource/:studioId/:resourceId",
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

      const serviceResources = await ServiceResource.findAll({
        where: {
          resourceId,
        },
      });
      return res.json(serviceResources);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// get by studio serviceid resourceid
serviceResourceRoutes.get(
  "/service-resource/:studioId/:serviceId/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, serviceId, resourceId } = req.params;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const serviceResources = await ServiceResource.findAll({
        where: {
          serviceId,
          resourceId,
        },
      });
      return res.json(serviceResources);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
serviceResourceRoutes.post(
  "/service-resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, serviceId, resourceId, quantity } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const resource = await Resource.findByPk(resourceId);
      if (resource?.studioId !== studioId)
        return endpointBadRequest(res, "Resource not belongs to the studio");

      const existed = await ServiceResource.findOne({
        where: { serviceId, resourceId }
      })
      if (existed) return endpointBadRequest(res, "Existed");

      const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
      const studioOfService =
        await serviceService.getStudioOfService(serviceId);
      if (studioOfService?.id !== studioId)
        return endpointBadRequest(res, "Service not belongs to the studio");

      const sr = await ServiceResource.create({
        serviceId,
        resourceId,
        quantity,
      });
      return res.json(sr);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update
serviceResourceRoutes.put(
  "/service-resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, id, quantity } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const sr = await ServiceResource.findByPk(id);
      if (!sr) return endpointBadRequest(res, "Not found");
      sr.quantity = quantity;
      await sr.save();
      return res.json(sr);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete
serviceResourceRoutes.delete(
  "/service-resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { studioId, id } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const canManageStudio = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManageStudio) return endpointBadRequest(res, "Prohibited");

      const sr = await ServiceResource.findByPk(id);
      if (!sr) return endpointBadRequest(res, "Not found");

      await sr.destroy();
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
