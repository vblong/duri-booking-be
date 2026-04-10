import {
  SubscriptionInterval,
  SubscriptionPlan,
} from "./subscription-plan.model.js";

export class SubscriptionPlanService {
  async create(
    code: string,
    name: string,
    price: number,
    currency: string,
    interval: SubscriptionInterval,
  ) {
    try {
      const plan = await SubscriptionPlan.create({
        code,
        name,
        price,
        currency,
        interval,
        isActive: true,
      });
      return plan;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(
    id: number,
    code: string,
    name: string,
    price: number,
    currency: string,
    interval: SubscriptionInterval,
    isActive: boolean,
    features: string,
  ) {
    try {
      const plan = await SubscriptionPlan.findByPk(id);
      if (!plan) throw new Error("Not found");
      plan.name = name;
      plan.code = code;
      plan.price = price;
      plan.currency = currency;
      plan.interval = interval;
      plan.isActive = isActive;
      plan.features = features;
      await plan.save();
      return plan;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: number) {
    try {
      const plan = await SubscriptionPlan.findByPk(id);
      if (!plan) throw new Error("Not found");
      await plan.destroy();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getFreePlan() {
    try {
      const plan = await SubscriptionPlan.findOne({ where: { code: "free" } });
      return plan || null;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
