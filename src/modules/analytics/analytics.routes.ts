import express from "express";
import {
    allowAction,
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import { endpointError } from "../../../helper/endpoint_helper.js";
import { AnalyticsService } from "./analytics.service.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";

export const analyticsRoutes = express.Router();

// get analytics
analyticsRoutes.get(
    "/analytics/store/:storeId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    async (req: any, res) => {
        try {
            const { from, to } = req.query;
            const { storeId } = req.params;
            const analyticsService: AnalyticsService = diManagerV2.get(
                DiToken.Analytics,
            );
            const result = await analyticsService.statsOverview(
                storeId,
                new Date(from),
                new Date(to),
            );
            return res.json(result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
