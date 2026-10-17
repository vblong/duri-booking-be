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
import { CustomerTagService } from "./customer-tag.service.js";
import { Studio } from "../../../../db/model_registry.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";

export const customerTagRoutes = express.Router();

// create system tags for all studio if not existed
customerTagRoutes.get(
    "/customer-tag/system-tag/restore",
    authenticateToken,
    authorizeRoles(["admin"]),
    async (req, res) => {
        try {
            const studios = await (Studio as any).findAll({ raw: true });
            const ctService: CustomerTagService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG,
            );
            await Promise.all(
                studios.map((s: any) => ctService.createStoreSystemTag({ id: s.id })),
            );

            return endpointBoolean(res, true);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// Migration purpose only: browse through all studios and findout if they don't have any system tag then create it
customerTagRoutes.post(
    "/customer-tag/migrate/missing",
    authenticateToken,
    authorizeRoles(["admin"]),
    async (req: any, res) => {
        try {
            const ctService: CustomerTagService = diManagerV2.get(
                DiToken.CUSTOMER_TAG,
            );
            const result = await ctService.createAllStudiosSystemTag();
            return endpointBoolean(res, result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// get from my studios
customerTagRoutes.get(
    "/studio/:studioId/customer-tag",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_TAG_READ]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { studioId } = req.params;
            const ctService: CustomerTagService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG,
            );
            const tags = await ctService.getMyStudios(actor.id, studioId);
            return res.json(tags);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// create
customerTagRoutes.post(
    "/studio/:studioId/customer-tag",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_TAG_MANAGE]),
    async (req: any, res) => {
        try {
            const { studioId, name } = req.body;
            const ctService: CustomerTagService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG,
            );
            const tag = await ctService.createTag(studioId, name);
            return res.json(tag);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// update
customerTagRoutes.put(
    "/studio/:studioId/customer-tag",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_TAG_MANAGE]),
    async (req: any, res) => {
        try {
            const { id, newName } = req.body;
            const ctService: CustomerTagService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG,
            );
            const tag = await ctService.update(id, newName);
            return res.json(tag);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// delete
customerTagRoutes.delete(
    "/studio/:studioId/customer-tag/:tagId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_TAG_MANAGE]),
    async (req: any, res) => {
        try {
            const { tagId } = req.params;
            const ctService: CustomerTagService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG,
            );
            await ctService.delete(tagId);
            return endpointBoolean(res, true);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
