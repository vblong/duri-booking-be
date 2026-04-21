import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../../helper/authentication.js";
import {
    endpointBoolean,
    endpointError,
} from "../../../../helper/endpoint_helper.js";
import { CustomerTagMapService } from "./customer-tag-map.service.js";
import { diManagerV2 } from "../../../../main.js";
import { SERVICE_TOKEN } from "../../../../modules/core/service-token.js";
import { CustomerTagMap } from "./customer-tag-map.model.js";

export const customerTagMapRoutes = express.Router();

// Assign tag
customerTagMapRoutes.post(
    "/customer-tag/map/:customerId/:tagId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const customerTagMapService: CustomerTagMapService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG_MAP,
            );
            const actor = req.user;
            const { customerId, tagId } = req.params;
            const tagMap: CustomerTagMap =
                await customerTagMapService.addTagController(
                    actor.id,
                    customerId,
                    tagId,
                );
            return res.json(tagMap);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// remove tag
customerTagMapRoutes.delete(
    "/customer-tag/map/:customerId/:tagId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const customerTagMapService: CustomerTagMapService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG_MAP,
            );
            const actor = req.user;
            const { customerId, tagId } = req.params;
            const result: boolean = await customerTagMapService.removeTagController(
                actor.id,
                customerId,
                tagId,
            );
            return endpointBoolean(res, result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
