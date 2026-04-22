import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../../helper/authentication.js";
import { endpointError } from "../../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../../main.js";
import { SERVICE_TOKEN } from "../../../../modules/core/service-token.js";
import { CustomerProfileService } from "./customer-profile.service.js";

export const customerProfileRoutes = express.Router();

// get by studioId
customerProfileRoutes.get(
    "/customer-profile/studio/:studioId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { studioId } = req.params;
            const { pageIndex, pageSize, searchTerm, sortOrder, sortKey } = req.query;
            const cpService: CustomerProfileService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_PROFILE,
            );
            const cps = await cpService.getByStudioId(
                actor.id,
                studioId,
                Number.parseInt(pageSize ?? "10") ?? 10,
                Number.parseInt(pageIndex ?? "1") ?? 1,
                searchTerm ?? "",
                sortOrder ?? "asc",
                sortKey ?? "name",
            );
            return res.json(cps);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
