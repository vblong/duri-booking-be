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
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { StudioSettingsService } from "./studio-settings.service.js";

export const router = express.Router();

// GET
router.get(
  "/studio-settings/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req: any, res) => {
    try {
      const { studioId } = req.params;
      const actor = req.user;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING
      );
      const settings = await studioSettingService.getByStudioId(
        actor.id,
        studioId
      );
      return res.json(settings);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

// get all
router.get("/studio-settings/:studioId/public", async (req: any, res) => {
  try {
    const { studioId } = req.params;
    const studioSettingService: StudioSettingsService = diManagerV2.get(
      SERVICE_TOKEN.STUDIO_SETTING
    );
    const settings = await studioSettingService.getByStudioId("", studioId);
    return res.json(settings);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// Create
router.post(
  "/studio-settings",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req: any, res) => {
    try {
      const { studioId, settings } = req.body;
      const actor = req.user;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING
      );
      const results = [];
      const result = await Promise.all(
        settings.map(
          (e: { key: string; isPrivate: boolean; value: string }) => {
            const { key, isPrivate, value } = e;
            return studioSettingService.createUpdate(
              actor.id,
              studioId,
              isPrivate ?? false,
              key,
              value
            );
          }
        )
      );
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

// Delete
router.delete(
  "/studio-settings/:studioId/:key",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req: any, res) => {
    try {
      const { studioId, key } = req.body;
      const actor = req.user;
      const studioSettingService: StudioSettingsService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING
      );
      await studioSettingService.delete(actor.id, studioId, key);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);
