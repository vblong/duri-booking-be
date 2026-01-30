import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
} from "../../helper/endpoint_helper.js";
import { Studio } from "../../db/model_registry.js";
import { v4 as uuidv4 } from "uuid";
import { canAccountEditStudio } from "./studio_service.js";
import { diManager } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// get all
router.get(
  "/studio-all",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const studios = await Studio.findAll();
      return res.json(studios);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// get by createdBy (get my studio)
router.get(
  "/studio",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const actor = req.user;
      if (!actor) return endpointBadRequest(res, "Can't identify actor");

      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
      const studios = await studioService.getMyStudios(actor.id);
      return res.json(studios);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// create
router.post(
  "/studio",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const data = {
        ...req.body,
        id: uuidv4(), // Ensure ID is UUID
      };
      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
      const studio = await studioService.create(req.user, data);
      return res.json(studio);
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

// update
router.put(
  "/studio/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      if (!req.user) return endpointBadRequest(res, "User not found");

      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
      const studio = await Studio.findByPk(req.params.id);
      if (!studio) {
        return endpointBadRequest(res, "Not found");
      }

      const canEdit = await canAccountEditStudio(req.user.id, req.params.id);
      if (!canEdit) return endpointBadRequest(res, "Not studio owner");

      const isHandleAllow = await studioService.isHandleAllow(
        req.body?.handle ?? "",
      );
      if (isHandleAllow) return endpointBadRequest(res, "Slug is not allowed");
      await studio.update(req.body);
      res.json(studio);
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

// delete
router.delete(
  "/studio/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      if (!req.user) return endpointBadRequest(res, "User not found");

      const studio = await Studio.findByPk(req.params.id);
      if (!studio) return endpointBadRequest(res, "Not found");

      const canEdit = await canAccountEditStudio(req.user.id, req.params.id);
      if (!canEdit) return endpointBadRequest(res, "Not studio owner");

      await studio.destroy();
      return res.json({ message: "Deleted successfully" });
    } catch (error) {
      return endpointError(res, error);
    }
  },
);

// get studio by id/handle (public route - no authentication required)
router.get("/studio/:input", async (req, res) => {
  try {
    const { input } = req.params;
    const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
    const studio = await studioService.getByIdHandle(input);
    if (!studio) return endpointBadRequest(res, "Studio not found");
    return res.json(studio);
  } catch (error) {
    return endpointError(res, error);
  }
});
