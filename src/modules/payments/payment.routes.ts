import express from "express";
import { authenticateToken } from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { SubscriptionUserInvoiceService } from "../subscription-user-invoice/subscription-user-invoice.service.js";
import { SubscriptionUserService } from "../subscription-user/subscription-user.service.js";
import { StripeService } from "./stripe/stripe.js";
import { UserRoleService } from "../user-role/user-role.service.js";
import { Constants } from "../../../consts.js";

export const router = express.Router();

router.post("/billing/checkout", authenticateToken, async (req: any, res) => {
  try {
    const { priceId } = req.body;
    const actor = req.user;
    const stripeService: StripeService = diManagerV2.get(SERVICE_TOKEN.STRIPE);
    const stripe = stripeService.getStripe();
    const customer = await stripe.customers.create({
      metadata: { user_id: actor.id },
    });

    const suService: SubscriptionUserService = diManagerV2.get(
      DiToken.SUBSCRIPTION_USER,
    );
    if (priceId === "free") {
      // Assign free plan
      const result = await suService.assignFreePlan(actor.id);

      // Assign role if not assigned
      const userRoleService: UserRoleService = diManagerV2.get(
        DiToken.USER_ROLE,
      );
      await userRoleService.assignByLevel(
        actor.id,
        Constants.ROLE_MANAGER_LEVEL,
        actor.id,
      );
      return res.json(result);
    }

    // 2️⃣ Create Checkout Session
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customer.id,
      line_items: [{ price: priceId, quantity: 1 }],
      subscription_data: {
        metadata: { user_id: actor.id },
      },
      metadata: {
        user_id: actor.id,
        plan_id: priceId,
      },
      success_url: `${process.env.FRONTEND_URL}/user-profile/subscription/active-plan?result=success`,
      cancel_url: `${process.env.FRONTEND_URL}/user-profile/subscription/choose-a-plan`,
    });
    return res.json({ url: session.url });
  } catch (err: any) {
    return endpointError(res, err);
  }
});

router.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    try {
      const sig = req.headers["stripe-signature"];
      const stripeService: StripeService = diManagerV2.get(
        SERVICE_TOKEN.STRIPE,
      );
      const stripe = stripeService.getStripe();

      const subscriptionUserService: SubscriptionUserService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER,
      );
      const suInvoiceService: SubscriptionUserInvoiceService = diManagerV2.get(
        DiToken.SubscriptionUserInvoice,
      );

      let event;
      try {
        event = stripe.webhooks.constructEvent(
          req.body,
          sig!,
          process.env.STRIPE_WEBHOOK_SECRET!,
        );
      } catch (err: any) {
        // Invalid signature: reject without asking Stripe to retry.
        return endpointBadRequest(res, err?.message);
      }

      const data: any = event.data.object;

      // Manually created Stripe payment links (e.g. extra services) are not
      // linked to an app account. Stripe still delivers their events here, so
      // ignore any event that does not carry an app user_id. Otherwise these
      // events would throw (missing plan/user) or insert orphan invoices.
      const userId =
        data?.metadata?.user_id ??
        data?.parent?.subscription_details?.metadata?.user_id;
      if (!userId) {
        console.log(`Stripe event ${event.type} ignored: no user_id metadata`);
        return res.json({ received: true, ignored: true });
      }

      switch (event.type) {
        case "customer.created":
          console.log("====== TODO customer.created");
          break;
        case "checkout.session.completed":
          await subscriptionUserService.onCheckoutSessionCompleted(data);
          break;

        case "invoice.paid":
          await suInvoiceService.onInvoicePaid(data);
          break;

        case "invoice.payment_failed":
          console.log("====== TODO payment failed");

          break;
        case "customer.subscription.created":
          await subscriptionUserService.onCustomerSubscriptionCreated(data);
          break;
        case "customer.subscription.updated":
          await subscriptionUserService.onCustomerSubscriptionUpdated(data);
          break;

        case "customer.subscription.deleted":
          await subscriptionUserService.onCustomerSubscriptionDeleted(data);
          break;
      }

      return res.json({ received: true });
    } catch (err: any) {
      console.log("Some thing here?", err);
      return endpointError(res, err);
    }
  },
);
