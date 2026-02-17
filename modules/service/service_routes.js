import express from "express";
import { v4 as uuidv4 } from "uuid";
import { pool } from "../../db/db.js";
import { Service } from "../../db/model_registry.js";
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
  changeServiceImage,
  createService,
  deleteService,
  getServiceById,
  updateService,
} from "./service_service.js";
import { diManager, diManagerV2 } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// Get by service group id
router.get(
  "/services",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { serviceGroupId } = req.query;
      const services = await Service.findAll({ where: { serviceGroupId } });
      return res.json(services);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Get by ID
router.get(
  "/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const service = await getServiceById(id);
      return res.json(service);
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

// Create
router.post(
  "/services",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  upload.single("image"),
  async (req, res) => {
    try {
      const input = {
        ...req.body,
        id: req.fileUuid ?? uuidv4(),
        image: req?.file?.filename ?? null,
        createdBy: req.user.id,
      };
      const result = await createService(input);
      return endpointBoolean(res, result);
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

// update
router.put(
  "/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const input = { ...req.body, id: id };
      const result = await updateService(input);
      return endpointBoolean(res, result);
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

//  update image
router.post(
  "/service-image/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  upload.single("image"),
  normalizeImage,
  async (req, res) => {
    try {
      const { id } = req.params;
      if (!req?.file?.filename)
        return endpointBadRequest(res, "File must be provided");
      const result = await changeServiceImage(id, req.file.filename);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

router.delete(
  "/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const result = await deleteService(id);
      return endpointBoolean(res, result);
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

router.get("/v2/services/studio/:studioId", async (req, res) => {
  try {
    const { studioId } = req.params;
    const service = diManager.get(SERVICE_TOKEN.SERVICE);
    const servableServices = await service.getByStudio(studioId);
    return res.json(servableServices);
  } catch (err) {
    return endpointError(res, err);
  }
});

router.post("/services/get-by-studio", async (req, res) => {
  try {
    const { studioId } = req.body;
    if (!studioId) {
      return res.status(400).json({ error: "studioId is required" });
    }

    const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
    const validStudio = await studioService.studioValid(studioId);
    if (!validStudio) return res.json({ results: {} });

    const results = [];
    const [serviceExtras] = await pool.execute(
      `
      SELECT se.* FROM serviceExtra se 
      JOIN service s ON se.serviceId = s.id
      JOIN serviceGroup sg ON s.serviceGroupId = sg.id
      JOIN serviceCatalog sc ON sg.serviceCatalogId = sc.id
      WHERE sc.studioId = ? AND se.internal = 0 AND se.enabled = 1`,
      [studioId],
    );

    const [services] = await pool.execute(
      `
      SELECT s.* FROM service s
      JOIN serviceGroup sg ON s.serviceGroupId = sg.id
      JOIN serviceCatalog sc ON sg.serviceCatalogId = sc.id
      WHERE sc.studioId = ? AND s.internal = 0 AND s.enabled = 1
    `,
      [studioId],
    );
    const [serviceGroups] = await pool.execute(
      `
      SELECT sg.* FROM serviceGroup sg      
      JOIN serviceCatalog sc ON sg.serviceCatalogId = sc.id
      WHERE sc.studioId = ?
    `,
      [studioId],
    );

    const [serviceCatalogs] = await pool.execute(
      `SELECT * FROM serviceCatalog sc WHERE sc.studioId = ?`,
      [studioId],
    );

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
  } catch (error) {
    return endpointError(res, error);
  }
});
