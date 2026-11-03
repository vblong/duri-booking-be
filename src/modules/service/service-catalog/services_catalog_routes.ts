import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../../helper/authentication.js";
import { ServiceCatalogService } from "./service_catalog_service.js";
import {
  endpointBoolean,
  endpointError,
} from "../../../../helper/endpoint_helper.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";

export const serviceCatalogsRoutes = express.Router();

// Get all
serviceCatalogsRoutes.get(
  "/studio/:studioId/service-catalogs",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { studioId } = req.params;
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const serviceCatalogs = await scService.getByStudioId(studioId);
      return res.json(serviceCatalogs);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// get by id
serviceCatalogsRoutes.get(
  "/studio/:studioId/service-catalogs/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const serviceCatalogs = await scService.getById(id);
      return res.json(serviceCatalogs);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
serviceCatalogsRoutes.post(
  "/studio/:studioId/service-catalogs",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const input = { ...req.body, createdBy: req.user.id };
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const result = await scService.create(input);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update
serviceCatalogsRoutes.put(
  "/studio/:studioId/service-catalogs/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const input = { ...req.body, id: id };
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const result = await scService.update(input);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete
serviceCatalogsRoutes.delete(
  "/studio/:studioId/service-catalogs/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const scService: ServiceCatalogService = diManagerV2.get(
        DiToken.SERVICE_CATALOG,
      );
      const result = await scService.delete(id);
      return endpointBoolean(res, result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
