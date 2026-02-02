import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import { endpointError } from "../../../helper/endpoint_helper.js";
import { SubscriptionUser } from "./subscription-user.model.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { SubscriptionUserService } from "./subscription-user.service.js";
import { SubscriptionPlan } from "../subscription-plan/subscription-plan.model.js";

export const router = express.Router();

// all
router.get(
  "/subscription-user",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const subs = await SubscriptionUser.findAll();
      return res.json(subs);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// by account
router.get(
  "/subscription-user/user/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const subs = await SubscriptionUser.findAll({
        where: { userId: id },
      });
      return res.json(subs);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// by plan
router.get(
  "/subscription-user/plan/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const subs = await SubscriptionUser.findAll({
        where: { planId: id },
      });
      return res.json(subs);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// my plans
router.get(
  "/subscription-user/me",
  authenticateToken,
  async (req: any, res) => {
    try {
      const userId = req?.user?.id;
      let subs = (
        await SubscriptionUser.findAll({
          where: { userId },
        })
      ).map((e) => e.get({ plain: true }));
      const plans = await Promise.all(
        subs.map((e) => SubscriptionPlan.findByPk(e.planId)),
      );
      subs = subs.map((e) => ({
        ...e,
        plan: plans.find((p) => p?.id === e.planId),
      }));
      return res.json(subs);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create (Admin manual)
router.post(
  "/subscription-user",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const input = req.body;
      const suService: SubscriptionUserService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER,
      );
      const userPlan = await suService.create(input);
      return res.json(userPlan);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update (Admin manual)
router.put(
  "/subscription-user/:subId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { subId } = req.params;
      const input = req.body;
      const suService: SubscriptionUserService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER,
      );
      const userPlan = await suService.update(Number.parseInt(subId), input);
      return res.json(userPlan);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
