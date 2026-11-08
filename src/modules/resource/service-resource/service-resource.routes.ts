import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../../helper/endpoint_helper.js";
import { diManager, diManagerV2 } from "../../../../main.js";
import {
  DiToken,
  SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { ErrorEnum } from "../../errors/error.enum.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";
import { Resource } from "../resource.model.js";
import { ServiceResource } from "./service-resource.model.js";

export const serviceResourceRoutes = express.Router();

// get by studio serviceid
serviceResourceRoutes.get(
  "/studio/:studioId/service-resource/:serviceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { serviceId } = req.params;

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
  "/studio/:studioId/service-resource/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { resourceId } = req.params;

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
  "/studio/:studioId/service-resource/:serviceId/:resourceId",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { serviceId, resourceId } = req.params;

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
  "/studio/:studioId/service-resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const { studioId, serviceId, resourceId, quantity } = req.body;

      const resource = await Resource.findByPk(resourceId);
      if (resource?.studioId !== studioId)
        return endpointBadRequest(res, "Resource not belongs to the studio");

      const existed = await ServiceResource.findOne({
        where: { serviceId, resourceId },
      });
      if (existed) return endpointBadRequest(res, "Existed");

      const serviceService = diManagerV2.get(DiToken.SERVICE);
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
  "/studio/:studioId/service-resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const { id, quantity } = req.body;

      const sr = await ServiceResource.findByPk(id);
      if (!sr) return endpointBadRequest(res, ErrorEnum.NotFound);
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
  "/studio/:studioId/service-resource",
  authenticateToken,
  authorizeRoles(["manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const { id } = req.body;

      const sr = await ServiceResource.findByPk(id);
      if (!sr) return endpointBadRequest(res, ErrorEnum.NotFound);

      await sr.destroy();
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
