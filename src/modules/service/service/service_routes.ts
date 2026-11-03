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
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { ServiceCatalog } from "../service-catalog/service_catalog_model.js";
import { ServiceExtra } from "../service-extra/service_extra_model.js";
import { ServiceGroup } from "../service-group/service_group_model.js";
import { Service } from "./service_model.js";
import { ServiceService } from "./service_service.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";

export const serviceRoutes = express.Router();

// Get by service group id
serviceRoutes.get(
  "/studio/:studioId/services",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { serviceGroupId } = req.query;
      const services = await Service.findAll({ where: { serviceGroupId } });
      return res.json(services);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Get by ID
serviceRoutes.get(
  "/studio/:studioId/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_READ]),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const service = await serviceService.getById(id);
      return res.json(service);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// Create
serviceRoutes.post(
  "/studio/:studioId/services",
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
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const s = await serviceService.create(input);
      return res.json(s);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// update
serviceRoutes.put(
  "/studio/:studioId/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const input = { ...req.body, id: id };
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const result = await serviceService.update(input);
      return res.json(result);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

//  update image
serviceRoutes.post(
  "/studio/:studioId/service-image/:id",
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
      const serviceService = diManagerV2.get(DiToken.SERVICE);
      const result = await serviceService.changeImage(id, req.file.filename);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

serviceRoutes.delete(
  "/studio/:studioId/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const { id } = req.params;
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const result = await serviceService.delete(id);
      return endpointBoolean(res, result);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// Public endpoint
serviceRoutes.get("/v2/services/studio/:studioId", async (req, res) => {
  try {
    const { studioId } = req.params;
    const service = diManagerV2.get(DiToken.SERVICE);
    const servableServices = await service.getByStudio(studioId);
    return res.json(servableServices);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// Public endpoint
serviceRoutes.post("/services/get-by-studio", async (req, res) => {
  try {
    const { studioId } = req.body;
    if (!studioId) {
      return res.status(400).json({ error: "studioId is required" });
    }

    const studioService = diManagerV2.get(DiToken.STUDIO);
    const validStudio = await studioService.studioValid(studioId);
    if (!validStudio) return res.json({ results: {} });

    const results: any = [];
    const serviceCatalogs: any[] = await ServiceCatalog.findAll({
      where: { studioId },
      raw: true,
    });
    const serviceGroups: any[] = serviceCatalogs.length
      ? await ServiceGroup.findAll({
        where: { serviceCatalogId: serviceCatalogs.map((sc) => sc.id) },
        raw: true,
      })
      : [];
    const services: any[] = serviceGroups.length
      ? await Service.findAll({
        where: { serviceGroupId: serviceGroups.map((sg) => sg.id) },
        raw: true,
      })
      : [];
    const serviceExtras: any[] = services.length
      ? await ServiceExtra.findAll({
        where: { serviceId: services.map((s) => s.id) },
        raw: true,
      })
      : [];

    if (services.length === 0) {
      return res.status(404).json({ message: "No services found" });
    }

    serviceCatalogs.forEach((serviceCatalog) => {
      results.push({
        ...serviceCatalog,
        serviceGroups: serviceGroups
          .filter((sg) => sg.serviceCatalogId === serviceCatalog?.id)
          .map((serviceGroup) => {
            return {
              ...serviceGroup,
              services: services
                .filter((s) => s.serviceGroupId === serviceGroup?.id)
                .map((service) => ({
                  ...service,
                  serviceExtras: serviceExtras.filter(
                    (extra) => extra.serviceId === service.id,
                  ),
                })),
            };
          }),
      });
    });
    return res.status(200).json({ results });
  } catch (error: any) {
    return endpointError(res, error);
  }
});
