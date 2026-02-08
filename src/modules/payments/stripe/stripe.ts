import Stripe from "stripe";

export class StripeService {
  stripe!: Stripe;

  constructor() {
    this.init();
  }

  init() {
    const secret_key = process.env.STRIPE_SECRET_KEY;
    if (!secret_key) throw new Error("Stripe secret key not available");
    this.stripe = new Stripe(secret_key, { apiVersion: "2026-01-28.clover" });
  }

  getStripe(): Stripe {
    return this.stripe;
  }
}
