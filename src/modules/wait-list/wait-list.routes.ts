import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import {
    endpointBoolean,
    endpointError,
    endpointStatusError,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import { StudioPermission } from "../studio-role/studio-permission.js";
import { WaitListServiceService } from "../wait-list-services/wait-list-service.service.js";
import { WaitListService } from "./wait-list.service.js";
import { ServiceService } from "../service/service/service_service.js";

export const waitListRoutes = express.Router();

// Create (client)
waitListRoutes.post("/wait-list", async (req, res) => {
    try {
        const waitListService: WaitListService = diManagerV2.get(DiToken.WaitList);
        const waitListServiceService: WaitListServiceService = diManagerV2.get(
            SERVICE_TOKEN.WAIT_LIST_SERVICE,
        );
        const { studioId, serviceIds, serviceExtraIds } = req.body;

        const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
        const seService: ServiceExtraService = diManagerV2.get(
            DiToken.SERVICE_EXTRA,
        );
        const allServicesInStudio: boolean[] = await Promise.all(
            serviceIds.map((id: string) =>
                serviceService.isServiceInStudio(id, studioId),
            ),
        );
        if (allServicesInStudio.includes(false))
            throw new Error("A service not belong to the studio");

        const allServiceExtrasInStudio: boolean[] = await Promise.all(
            serviceExtraIds.map((id: string) =>
                seService.isServiceExtraInStudio(id, studioId),
            ),
        );
        if (allServiceExtrasInStudio.includes(false))
            throw new Error("A service not belong to the studio");
        // Validation completed

        const entry = await waitListService.create(req.body);
        await waitListServiceService.create(
            entry.id,
            studioId,
            serviceIds,
            serviceExtraIds,
        );

        return res.json(entry);
    } catch (err: any) {
        return endpointError(res, err);
    }
});

// get by studio and date ranges
/** @deprecated Use POST /v2/studio/:studioId/wait-list. Reads studioId from the body instead of the URL the permission was checked for, and takes the UTC date of the instants it is sent; to be removed. */
waitListRoutes.post(
    "/studio/:studioId/wait-list",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.BOOKING_WAITLIST_READ]),
    async (req: any, res) => {
        try {
            const { studioId, statuses, dateFrom, dateTo, includeFlexible } =
                req.body;
            const waitListService: WaitListService = diManagerV2.get(
                DiToken.WaitList,
            );
            const entries = await waitListService.getByStudio(
                studioId,
                statuses,
                new Date(dateFrom),
                new Date(dateTo),
                includeFlexible,
            );
            return res.json(entries);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// get by studio and date ranges. Body: statuses, dateFrom, dateTo ("YYYY-MM-DD" or an ISO
// date-time, read in the studio's timezone, both inclusive), includeFlexible.
waitListRoutes.post(
    "/v2/studio/:studioId/wait-list",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.BOOKING_WAITLIST_READ]),
    async (req: any, res) => {
        try {
            const { studioId } = req.params;
            const { statuses, dateFrom, dateTo, includeFlexible } = req.body ?? {};
            const waitListService: WaitListService = diManagerV2.get(
                DiToken.WaitList,
            );
            const entries = await waitListService.getByStudioV2(
                studioId,
                statuses,
                dateFrom,
                dateTo,
                includeFlexible,
            );
            return res.json(entries);
        } catch (err: any) {
            return endpointStatusError(res, err);
        }
    },
);

// update
// TODO(security): the entry is not checked to belong to :studioId, so a manager of any studio can change another studio's entry by id. Same for delete below. Needs the studio check sweep (see getBookingByDates).
waitListRoutes.put(
    "/studio/:studioId/wait-list/:id",
    authenticateToken,
    authorizeRoles(["manager"]),
    authorizeStudioPermission([StudioPermission.BOOKING_WAITLIST_MANAGE]),
    async (req: any, res) => {
        try {
            const waitListService: WaitListService = diManagerV2.get(
                DiToken.WaitList,
            );
            const { id } = req.params;
            const { status, notes } = req.body;
            const entry = await waitListService.update(id, status, notes);
            return res.json(entry);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// delete
// TODO(security): see the update route above, the entry is not checked to belong to :studioId.
waitListRoutes.delete(
    "/studio/:studioId/wait-list/:id",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.BOOKING_WAITLIST_MANAGE]),
    async (req: any, res) => {
        try {
            const waitListService: WaitListService = diManagerV2.get(
                DiToken.WaitList,
            );
            const { id } = req.params;
            const result = await waitListService.deleteById(id);
            return endpointBoolean(res, result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
