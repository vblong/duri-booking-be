import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import { endpointError } from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { NotificationPreferencesService } from "./notification-preferences.service.js";

export const notificationPreferencesRoutes = express.Router();

// toggle own
notificationPreferencesRoutes.post(
    "/notification-preferences",
    authenticateToken,
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { event, channel, enabled } = req.body;
            const npService: NotificationPreferencesService = diManagerV2.get(
                SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
            );
            const noti = await npService.toggleOwn(actor.id, event, channel, enabled);
            return res.json(noti);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// toggle studio
notificationPreferencesRoutes.post(
    "/notification-preferences/studio",
    authenticateToken,
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { userId, studioId, event, channel, enabled } = req.body;
            const npService: NotificationPreferencesService = diManagerV2.get(
                SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
            );
            const noti = await npService.toggleStudio(
                actor.id,
                userId,
                studioId,
                event,
                channel,
                enabled,
            );
            return res.json(noti);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// get my own
notificationPreferencesRoutes.get(
    "/notification-preferences/me",
    authenticateToken,
    async (req: any, res) => {
        try {
            const actor = req.user;
            const npService: NotificationPreferencesService = diManagerV2.get(
                SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
            );
            const noti = await npService.getMy(actor.id);
            return res.json(noti);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// get from my studio
notificationPreferencesRoutes.get(
    "/notification-preferences/studio/:studioId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { studioId } = req.params;
            const npService: NotificationPreferencesService = diManagerV2.get(
                SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
            );
            const noti = await npService.getMyStudioNotis(actor.id, studioId);
            return res.json(noti);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
