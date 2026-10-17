import express from "express";
import {
    allowAction,
    authenticateToken,
    authorizeRoles,
} from "../../../../helper/authentication.js";
import {
    endpointBoolean,
    endpointError,
} from "../../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { CustomerService } from "./customer.service.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";

export const customerRoutes = express.Router();

// create
customerRoutes.post(
    "/studio/:studioId/customer",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([
        StudioPermission.CUSTOMER_BASIC_MANAGE,
        StudioPermission.CUSTOMER_CONTACT_MANAGE,
    ]),
    async (req: any, res) => {
        try {
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const customer = await customerService.create(req.body);
            return res.json(customer);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// update basic
customerRoutes.put(
    "/studio/:studioId/customer/basic",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_BASIC_MANAGE]),
    async (req: any, res) => {
        try {
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const customer = await customerService.update(req.body, true);
            return res.json(customer);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// update advanced
customerRoutes.put(
    "/studio/:studioId/customer/advanced",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_CONTACT_MANAGE]),
    async (req: any, res) => {
        try {
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const customer = await customerService.update(req.body, false);
            return res.json(customer);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// search by phone
customerRoutes.get(
    "/studio/:studioId/customer/phone/:phone",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_CONTACT_READ]),
    async (req: any, res) => {
        try {
            const { phone } = req.params;
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const customer = await customerService.searchByPhone(phone);
            return res.json(customer);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// delete
customerRoutes.delete(
    "/studio/:studioId/customer/:customerId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.CUSTOMER_DELETE]),
    async (req: any, res) => {
        try {
            const { customerId } = req.params;
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const result = await customerService.delete(Number.parseInt(customerId));
            return endpointBoolean(res, result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
