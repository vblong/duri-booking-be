import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import { SubscriptionPlan } from "./subscription-plan.model.js";
import {
  endpointBoolean,
  endpointError,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { SubscriptionPlanService } from "./subscription-plan.service.js";
export const router = express.Router();

router.get(
  "/subscription-plan",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const plans = await SubscriptionPlan.findAll();
      return res.json(plans);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Create
router.post(
  "/subscription-plan",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { code, name, price, currency, interval } = req.body;
      const spService: SubscriptionPlanService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_PLAN,
      );
      const plan = await spService.create(
        code,
        name,
        price,
        currency,
        interval,
      );
      return res.json(plan);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Update
router.put(
  "/subscription-plan/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { code, name, price, currency, interval, isActive, features } =
        req.body;
      const spService: SubscriptionPlanService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_PLAN,
      );
      const plan = await spService.update(
        Number.parseInt(id),
        code,
        name,
        price,
        currency,
        interval,
        isActive,
        features,
      );
      return res.json(plan);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Delete
router.delete(
  "/subscription-plan/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const spService: SubscriptionPlanService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_PLAN,
      );
      const result = await spService.delete(Number.parseInt(id));
      return endpointBoolean(res, result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
