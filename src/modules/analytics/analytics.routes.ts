import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import { endpointError } from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";
import { AnalyticsService } from "./analytics.service.js";

export const analyticsRoutes = express.Router();

// get analytics
analyticsRoutes.get(
    "/studio/:studioId/analytics",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.ANALYTICS_READ]),
    async (req: any, res) => {
        try {
            const { from, to } = req.query;
            const { studioId } = req.params;
            const analyticsService: AnalyticsService = diManagerV2.get(
                DiToken.Analytics,
            );
            const result = await analyticsService.statsOverview(
                studioId,
                new Date(from),
                new Date(to),
            );
            return res.json(result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// download csv
analyticsRoutes.get(
    "/studio/:studioId/analytics/csv",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.ANALYTICS_EXPORT]),
    async (req: any, res) => {
        try {
            const { from, to, language } = req.query;
            const { studioId } = req.params;
            const analyticsService: AnalyticsService = diManagerV2.get(
                DiToken.Analytics,
            );
            const csv = await analyticsService.export(
                studioId,
                new Date(from),
                new Date(to),
                "csv",
                language ?? "de",
            );

            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader(
                "Content-Disposition",
                'attachment; filename="revenue-export.csv"',
            );

            return res.send(csv);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// download pdf
analyticsRoutes.get(
    "/studio/:studioId/analytics/pdf",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.ANALYTICS_EXPORT]),
    async (req: any, res) => {
        try {
            const { from, to, language } = req.query;
            const { studioId } = req.params;
            const analyticsService: AnalyticsService = diManagerV2.get(
                DiToken.Analytics,
            );
            const pdf = await analyticsService.export(
                studioId,
                new Date(from),
                new Date(to),
                "pdf",
                language ?? "de",
            );

            res.setHeader("Content-Type", "application/pdf");

            res.setHeader(
                "Content-Disposition",
                'attachment; filename="umsatzbericht.pdf"',
            );

            return res.send(pdf);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
