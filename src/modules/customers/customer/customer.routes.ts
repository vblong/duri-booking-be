import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../../helper/authentication.js";
import { endpointError } from "../../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { CustomerService } from "./customer.service.js";

export const customerRoutes = express.Router();

// create
customerRoutes.post(
    "/customer",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );
            const actor = req.user;
            const customer = await customerService.create(actor.id, req.body);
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
    async (req: any, res) => {
        try {
            const customerService: CustomerService = diManagerV2.get(
                DiToken.CUSTOMER,
            );

            const actor = req.user;
            const customer = await customerService.update(actor.id, req.body);
            return res.json(customer);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
