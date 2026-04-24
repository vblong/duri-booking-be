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
import { Customer } from "./customer.model.js";

export const customerRoutes = express.Router();

// create
customerRoutes.post(
    "/customer",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view", "manage"]),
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

// update
customerRoutes.put(
    "/customer",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view", "manage"]),
    async (req: any, res) => {
        try {
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const customer = await customerService.update(req.body);
            return res.json(customer);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// search by phone
customerRoutes.get(
    "/customer/store/:storeId/phone/:phone",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    async (req, res) => {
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
    "/customer/:storeId/:customerId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store", "manage"]),
    async (req, res) => {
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
