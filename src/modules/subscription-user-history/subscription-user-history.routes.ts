import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointBoolean,
  endpointError,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { SubscriptionUserHistoryService } from "./subscription-user-history.service.js";
import { SubscriptionUserHistory } from "./subscription-user-history.model.js";
import { Op } from "sequelize";

export const subscriptionUserHistoryRoutes = express.Router();

/**
 * Filterable by date range
 * paginable
 */

// all by user (admin)
subscriptionUserHistoryRoutes.post(
  "/subscription-user-history/user",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { pageIndex, pageSize, userId, sortBy, sortOrder, from, to } =
        req.body;
      const offset = (pageIndex - 1) * pageSize;
      const limit = pageSize;
      const entries = await SubscriptionUserHistory.findAll({
        where: {
          userId,
          createdAt: {
            [Op.between]: [from, to],
          },
        },
        order: [[sortBy, sortOrder]],
        limit,
        offset,
      });
      return res.json(entries);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// my history
subscriptionUserHistoryRoutes.post(
  "/subscription-user-history/my",
  authenticateToken,
  async (req: any, res) => {
    try {
      const { pageIndex, pageSize, sortBy, sortOrder, from, to } = req.body;
      const offset = (pageIndex - 1) * pageSize;
      const limit = pageSize;
      const entries = await SubscriptionUserHistory.findAll({
        where: {
          userId: req.user.id,
          createdAt: {
            [Op.between]: [from, to],
          },
        },
        order: [[sortBy, sortOrder]],
        limit,
        offset,
      });
      return res.json(entries);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create manually by admin
subscriptionUserHistoryRoutes.post(
  "/subscription-user-history",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req: any, res) => {
    try {
      const {
        userId,
        planId,
        provider,
        providerCustomerId,
        providerSubId,
        status,
        startedAt,
        endedAt,
        endedReason,
      } = req.body;
      const suhService: SubscriptionUserHistoryService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER_HISTORY,
      );
      const newEntry = await suhService.create({
        userId,
        planId,
        provider,
        providerCustomerId,
        providerSubId,
        status,
        startedAt,
        endedAt,
        endedReason,
        updatedBy: req.user.id,
      });
      return res.json(newEntry);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update manually by admin
subscriptionUserHistoryRoutes.put(
  "/subscription-user-history/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req: any, res) => {
    try {
      const {
        userId,
        planId,
        provider,
        providerCustomerId,
        providerSubId,
        status,
        startedAt,
        endedAt,
        endedReason,
      } = req.body;
      const { id } = req.params;
      const suhService: SubscriptionUserHistoryService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER_HISTORY,
      );
      const newEntry = await suhService.update(Number.parseInt(id), {
        userId,
        planId,
        provider,
        providerCustomerId,
        providerSubId,
        status,
        startedAt,
        endedAt,
        endedReason,
        updatedBy: req.user.id,
      });
      return res.json(newEntry);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete manually by admin
subscriptionUserHistoryRoutes.delete(
  "/subscription-user-history/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const suhService: SubscriptionUserHistoryService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER_HISTORY,
      );
      const result: boolean = await suhService.delete(Number.parseInt(id));
      return endpointBoolean(res, result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
