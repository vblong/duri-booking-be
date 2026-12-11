import express from "express";
import { v4 as uuidv4 } from "uuid";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { Studio } from "./studio_model.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { SupportAccessService } from "../support-access/support-access.service.js";

export const studioRoutes = express.Router();

// ADMIN only get all
studioRoutes.get(
  "/studio-all",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const studios = await Studio.findAll();
      return res.json(studios);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Authorize permission by access token -
// get by createdBy (get my studio)
studioRoutes.get(
  "/studio",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studios = await studioService.getMyStudios(actor.id);
      return res.json(studios);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
// creating brand new studio
// no need for studio-based authorization check
// TODO: need subscription checks
studioRoutes.post(
  "/studio",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req: any, res) => {
    try {
      const supportAccessService: SupportAccessService = diManagerV2.get(
        DiToken.SUPPORT_ACCESS,
      );
      if (await supportAccessService.isModeratorOnly(req.user.id)) {
        return endpointBadRequest(res, ErrorEnum.Prohibited);
      }

      const data = {
        ...req.body,
        id: uuidv4(), // Ensure ID is UUID
      };
      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await studioService.create(req.user, data);
      return res.json(studio);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// update
studioRoutes.put(
  "/studio/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req: any, res) => {
    try {
      if (!req.user) return endpointBadRequest(res, "User not found");

      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await Studio.findByPk(req.params.studioId);
      if (!studio) return endpointBadRequest(res, ErrorEnum.NotFound);
      const isHandleAllow = studioService.isHandleAllow(req.body?.handle ?? "");
      if (isHandleAllow) return endpointBadRequest(res, "Slug is not allowed");
      await studio.update(req.body);
      res.json(studio);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// delete
studioRoutes.delete(
  "/studio/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req: any, res) => {
    try {
      const studio = await Studio.findByPk(req.params.studioId);
      if (!studio) return endpointBadRequest(res, ErrorEnum.NotFound);
      await studio.destroy();
      return endpointSuccess(res);
    } catch (error: any) {
      return endpointError(res, error);
    }
  },
);

// get studio by id/handle (public route - no authentication required)
studioRoutes.get("/studio/:input", async (req, res) => {
  try {
    const { input } = req.params;
    const studioService = diManagerV2.get(DiToken.STUDIO);
    const studio = await studioService.getByIdHandle(input);
    if (!studio) return endpointBadRequest(res, ErrorEnum.NotFound);
    return res.json(studio);
  } catch (error: any) {
    return endpointError(res, error);
  }
});
