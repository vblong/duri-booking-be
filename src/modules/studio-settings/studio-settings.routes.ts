import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { StudioSettingsService } from "./studio-settings.service.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";

export const router = express.Router();

// GET
router.get(
  "/studio/:studioId/studio-settings",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req: any, res) => {
    try {
      const { studioId } = req.params;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING,
      );
      const settings = await studioSettingService.getByStudioId(
        studioId,
        false,
      );
      return res.json(settings);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// get all
// For customer who books a service
router.get(
  "/studio/:studioId/studio-settings/public",
  async (req: any, res) => {
    try {
      const { studioId } = req.params;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING,
      );
      const settings = await studioSettingService.getByStudioId(studioId, true);
      return res.json(settings);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Create
router.post(
  "/studio/:studioId/studio-settings",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req: any, res) => {
    try {
      const { studioId, settings } = req.body;
      const actor = req.user;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING,
      );
      const result = await Promise.all(
        settings.map(
          (e: { key: string; isPrivate: boolean; value: string }) => {
            const { key, isPrivate, value } = e;
            return studioSettingService.createUpdate(
              actor.id,
              studioId,
              isPrivate ?? false,
              key,
              value,
            );
          },
        ),
      );
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Delete
router.delete(
  "/studio-settings/:studioId/:key",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req: any, res) => {
    try {
      const { studioId, key } = req.body;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        DiToken.STUDIO_SETTING,
      );
      await studioSettingService.delete(studioId, key);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
