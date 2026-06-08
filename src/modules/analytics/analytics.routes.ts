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

// download csv
analyticsRoutes.get(
    "/analytics/store/:storeId/csv",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    async (req: any, res) => {
        try {
            const { from, to, language } = req.query;
            const { storeId } = req.params;
            const analyticsService: AnalyticsService = diManagerV2.get(
                DiToken.Analytics,
            );
            const csv = await analyticsService.export(
                storeId,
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
    "/analytics/store/:storeId/pdf",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    async (req: any, res) => {
        try {
            const { from, to, language } = req.query;
            const { storeId } = req.params;
            const analyticsService: AnalyticsService = diManagerV2.get(
                DiToken.Analytics,
            );
            const pdf = await analyticsService.export(
                storeId,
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
