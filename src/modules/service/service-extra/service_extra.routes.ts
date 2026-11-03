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
import { v4 as uuidv4 } from "uuid";
import { ServiceExtra } from "./service_extra_model.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";
import { ErrorEnum } from "../../errors/error.enum.js";

export const serviceExtraRoutes = express.Router();

// Get by service id
serviceExtraRoutes.get(
  "/studio/:studioId/service-extra",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { serviceId } = req.query;
      const serviceExtras = await ServiceExtra.findAll({
        where: { serviceId },
      });
      return res.json(serviceExtras);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// get by id
// TODO Frontend never uses
serviceExtraRoutes.get(
  "/studio/:studioId/service-extra/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req, res) => {
    try {
      const serviceExtra = await ServiceExtra.findByPk(req.params.id);
      if (!serviceExtra) return endpointBadRequest(res, ErrorEnum.NotFound);
      return res.json(serviceExtra);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
serviceExtraRoutes.post(
  "/studio/:studioId/service-extra",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req, res) => {
    try {
      // Get the count of existing service extras for the specific serviceId
      const existingServiceExtras = await ServiceExtra.count({
        where: {
          serviceId: req.body.serviceId,
        },
      });
      const sortOrder = existingServiceExtras;

      const data = {
        ...req.body,
        id: uuidv4(), // Ensure ID is UUID
        sortOrder,
      };
      const serviceExtra = await ServiceExtra.create(data);
      return res.status(200).json(serviceExtra);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// update
serviceExtraRoutes.put(
  "/studio/:studioId/service-extra/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceExtra = await ServiceExtra.findByPk(req.params.id);
      if (!serviceExtra) {
        return endpointBadRequest(res, ErrorEnum.NotFound);
      }
      await serviceExtra.update(req.body);
      res.json(serviceExtra);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete
serviceExtraRoutes.delete(
  "/studio/:studioId/service-extra/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceExtra = await ServiceExtra.findByPk(req.params.id);
      if (!serviceExtra) {
        return endpointBadRequest(res, ErrorEnum.NotFound);
      }
      await serviceExtra.destroy();
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
