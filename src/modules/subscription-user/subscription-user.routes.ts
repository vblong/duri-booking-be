import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
} from "../../../helper/endpoint_helper.js";
import { SubscriptionUser } from "./subscription-user.model.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { SubscriptionUserService } from "./subscription-user.service.js";
import { SubscriptionPlan } from "../subscription-plan/subscription-plan.model.js";
import { StripeService } from "../payments/stripe/stripe.js";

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

// create session link
router.post(
  "/subscription-user/payment-link",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { priceId, userId, trialPeriodDays: trialDaysInput } = req.body;

      let trialPeriodDays = 30;
      if (
        trialDaysInput !== undefined &&
        trialDaysInput !== null &&
        trialDaysInput !== ""
      ) {
        const parsed = Number(trialDaysInput);
        if (!Number.isInteger(parsed) || parsed < 0 || parsed > 180) {
          return endpointBadRequest(
            res,
            "trialPeriodDays must be an integer between 0 and 180",
          );
        }
        trialPeriodDays = parsed;
      }

      const stripeService: StripeService = diManagerV2.get(
        SERVICE_TOKEN.STRIPE,
      );
      const stripe = stripeService.getStripe();
      const customer = await stripe.customers.create({
        metadata: { user_id: userId },
      });

      // Create session
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customer.id,
        line_items: [{ price: priceId, quantity: 1 }],
        subscription_data: {
          metadata: { user_id: userId },
          ...(trialPeriodDays > 0
            ? { trial_period_days: trialPeriodDays }
            : {}),
        },
        metadata: {
          user_id: userId,
          plan_id: priceId,
        },
        success_url: `${process.env.FRONTEND_URL}/user-profile/subscription/active-plan?result=success`,
        cancel_url: `${process.env.FRONTEND_URL}/user-profile/subscription/choose-a-plan`,
      });

      return res.json({ url: session.url });
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

router.post(
  "/subscription-user/cancel",
  authenticateToken,
  async (req: any, res) => {
    try {
      const { subId } = req.body;
      const actor = req.user;
      const sub = await SubscriptionUser.findByPk(subId);
      if (!sub) return endpointBadRequest(res, "Sub not found");
      if (sub.userId !== actor.id) return endpointBadRequest(res, "Prohibited");

      const stripeSubscriptionId = sub.providerSubId;
      const stripeService: StripeService = diManagerV2.get(
        SERVICE_TOKEN.STRIPE,
      );
      const stripe = stripeService.getStripe();
      await stripe.subscriptions.update(stripeSubscriptionId, {
        cancel_at_period_end: true,
      });

      return res.json(sub);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
