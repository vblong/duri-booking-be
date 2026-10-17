import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../../helper/authentication.js";
import {
    endpointBoolean,
    endpointError,
} from "../../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../../main.js";
import {
    DiToken,
    SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { CustomerProfileService } from "./customer-profile.service.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";

export const customerProfileRoutes = express.Router();

// get by studioId
customerProfileRoutes.get(
    "/studio/:studioId/customer-profile",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_BASIC_READ]),
    async (req: any, res) => {
        try {
            const { studioId } = req.params;
            const {
                pageIndex,
                pageSize,
                searchTerm,
                sortOrder,
                sortKey,
                tagIds,
                favEmployeeIds,
            } = req.query;
            const cpService: CustomerProfileService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_PROFILE,
            );
            const paginable = {
                pageSize: Number.parseInt(pageSize ?? "10") ?? 10,
                pageIndex: Number.parseInt(pageIndex ?? "1") ?? 1,
                searchTerm: searchTerm ?? "",
                sortOrder: sortOrder ?? "asc",
                sortKey: sortKey ?? "name",
            };
            const filters = {
                tagIds: tagIds?.split(",") ?? [],
                favEmployeeIds: favEmployeeIds?.split(",") ?? [],
            };
            const cps = await cpService.getByStudioId(studioId, paginable, filters);
            return res.json(cps);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// get by bookingIds
customerProfileRoutes.get(
    "/studio/:studioId/customer-profile/bookings",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    // authorizeStudioPermission([StudioPermission.CUSTOMER_BASIC_READ]),
    async (req: any, res) => {
        try {
            const { ids } = req.query;
            const cpService: CustomerProfileService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_PROFILE,
            );
            const cps = await cpService.getByBookingIds(ids?.split(",") ?? []);
            return res.json(cps);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// resync profiles
customerProfileRoutes.post(
    "/customer-profile/resync",
    authenticateToken,
    authorizeRoles(["admin"]),
    async (req, res) => {
        try {
            const cpService: CustomerProfileService = diManagerV2.get(
                DiToken.CUSTOMER_PROFILE,
            );
            await cpService.resyncProfiles();
            return endpointBoolean(res, true);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
