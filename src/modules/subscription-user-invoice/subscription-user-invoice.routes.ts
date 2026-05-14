import express from "express";
import { authenticateToken } from "../../../helper/authentication.js";
import { endpointError } from "../../../helper/endpoint_helper.js";
import { SubscriptionUserInvoice } from "./subscription-user-invoice.model.js";

export const subscriptionUserInvoiceRoutes = express.Router();

subscriptionUserInvoiceRoutes.get(
    "/subscription-user-invoice/me",
    authenticateToken,
    async (req: any, res) => {
        try {
            const user = req.user;
            let { pageIndex, pageSize } = req.query;
            pageIndex = Number.parseInt(pageIndex);
            pageSize = Number.parseInt(pageSize);
            const invoices = await SubscriptionUserInvoice.findAll({
                where: {
                    userId: user.id,
                },
                limit: pageSize,
                offset: Math.min(pageIndex - 1, 0) * pageSize,
                order: [["createdAt", "desc"]],
                raw: true,
            });
            return res.json(invoices);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
