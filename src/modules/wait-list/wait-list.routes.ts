import express from "express";
import {
    allowAction,
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import {
    endpointBoolean,
    endpointError,
} from "../../../helper/endpoint_helper.js";
import { WaitListService } from "./wait-list.service.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { WaitListServiceService } from "../wait-list-services/wait-list-service.service.js";

export const waitListRoutes = express.Router();

// Create (client)
waitListRoutes.post("/wait-list", async (req, res) => {
    try {
        const waitListService: WaitListService = diManagerV2.get(DiToken.WaitList);
        const waitListServiceService: WaitListServiceService = diManagerV2.get(
            SERVICE_TOKEN.WAIT_LIST_SERVICE,
        );
        const { studioId, serviceIds, serviceExtraIds } = req.body;

        const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
        const serviceExtraService = diManager.get(SERVICE_TOKEN.SERVICE_EXTRA);
        const allServicesInStudio: boolean[] = await Promise.all(
            serviceIds.map((id: string) =>
                serviceService.isServiceInStudio(id, studioId),
            ),
        );
        if (allServicesInStudio.includes(false))
            throw new Error("A service not belong to the studio");

        const allServiceExtrasInStudio: boolean[] = await Promise.all(
            serviceExtraIds.map((id: string) =>
                serviceExtraService.isServiceExtraInStudio(id, studioId),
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
waitListRoutes.post(
    "/wait-list/studio",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { studioId, statuses, dateFrom, dateTo, includeFlexible } =
                req.body;
            const waitListService: WaitListService = diManagerV2.get(
                DiToken.WaitList,
            );
            const entries = await waitListService.getByStudio(
                actor.id,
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

// update
waitListRoutes.put(
    "/wait-list/:id",
    authenticateToken,
    authorizeRoles(["manager"]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const waitListService: WaitListService = diManagerV2.get(
                DiToken.WaitList,
            );
            const { id } = req.params;
            const { studioId, status, notes } = req.body;
            const entry = await waitListService.update(
                actor.id,
                studioId,
                id,
                status,
                notes,
            );
            return res.json(entry);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// delete
waitListRoutes.delete(
    "/store/:storeId/wait-list/:id",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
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
