import { User } from "../../../db/model_registry.js";
import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StudioEmployee } from "../studio/studio-employee/studio-employee.model.js";
import { SubscriptionPlan } from "../subscription-plan/subscription-plan.model.js";
import {
  SubscriptionUser,
  SubscriptionUserProvider,
  SubscriptionUserStatus,
} from "./subscription-user.model.js";

export interface SubscriptionUserInput {
  userId: string;
  planId: number;
  status: SubscriptionUserStatus;
  provider: SubscriptionUserProvider;
  providerCustomerId: string;
  providerSubId: string;
  currentPeriodEnd: Date;
  pendingPlanId: number;
}
export class SubscriptionUserService {
  async create(input: SubscriptionUserInput) {
    try {
      const studioPlan = await SubscriptionUser.create(input);
      return studioPlan;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(id: number, input: SubscriptionUserInput) {
    try {
      const studioPlan = await SubscriptionUser.findByPk(id);
      if (!studioPlan) throw new Error("Not found");
      studioPlan.planId = input.planId;
      studioPlan.status = input.status;
      studioPlan.provider = input.provider;
      studioPlan.providerCustomerId = input.providerCustomerId;
      studioPlan.providerSubId = input.providerSubId;
      studioPlan.currentPeriodEnd = input.currentPeriodEnd;
      studioPlan.pendingPlanId = input.pendingPlanId;
      await studioPlan.save();
      return studioPlan;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async canCreateStudio(userId: string) {
    try {
      const plans = await SubscriptionUser.findAll({
        where: { userId },
      });
      if (plans.length === 0) return false;

      const sub: SubscriptionUser | undefined = plans[0];
      if (!sub) throw new Error("Error extracting user's subscription plan");
      const plan: SubscriptionPlan | null = await SubscriptionPlan.findByPk(
        sub.planId,
      );
      if (!plan) throw new Error("Error extracting subscription plan");
      const features = JSON.parse(plan.features);
      const maxStudio = Number.parseInt(features?.maxStudio);
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const allStudios = await studioEmployeeService.getByEmployeeId(userId);
      const numOwnStudios = allStudios.reduce(
        (acc: number, curr: StudioEmployee) =>
          acc + (curr.role === "owner" ? 1 : 0),
        0,
      );
      return numOwnStudios < maxStudio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getCurrentPlan(userId: string): Promise<SubscriptionPlan | null> {
    try {
      const su = await SubscriptionUser.findOne({ where: { userId } });
      if (!su) return null;
      const plan = await SubscriptionPlan.findByPk(su.planId);
      if (!plan) return null;
      return plan;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getBestPlan(
    userId: string,
  ): Promise<SubscriptionPlan | null | undefined> {
    try {
      const subs = await SubscriptionUser.findAll({ where: { userId } });
      let allPlans = await Promise.all(
        subs.map((s) => SubscriptionPlan.findByPk(s.planId)),
      );
      const mostExpensivePlan = allPlans.reduce(
        (max, current) =>
          (current?.price ?? 0) > (max?.price ?? 0) ? current : max,
        allPlans[0],
      );
      return mostExpensivePlan;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async isNumEmployeesMax(userId: string, studioId: string): Promise<boolean> {
    try {
      const plan: SubscriptionPlan | null | undefined =
        await this.getBestPlan(userId);
      if (!plan) return true;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const allEmployees = await studioEmployeeService.getByStudioId(studioId);
      const features = JSON.parse(plan.features);
      const maxEmployees = features?.maxEmployees ?? 0;
      return allEmployees.length >= maxEmployees;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async onCheckoutSessionCompleted(stripeEvent: any): Promise<void> {
    try {
      const userId = stripeEvent?.metadata?.user_id;
      const planCode = stripeEvent?.metadata?.plan_id;
      const freePlan = await SubscriptionPlan.findOne({
        where: { code: "free" },
      });
      const subPlan: SubscriptionPlan | null = await SubscriptionPlan.findOne({
        where: { code: planCode },
      });
      if (!subPlan) throw new Error("Error getting plan");
      if (!freePlan) throw new Error("Error getting pending plan");
      if (!userId) throw new Error("Error extracting user");
      if (!planCode) throw new Error("Error extracting planCode");

      let sub = await SubscriptionUser.findOne({
        where: { userId: userId, planId: subPlan.id },
      });
      // Update it
      if (sub) {
        sub.provider = SubscriptionUserProvider.STRIPE;
        sub.pendingPlanId = freePlan.id;
        sub.providerCustomerId = stripeEvent?.customer;
        sub.providerSubId = stripeEvent?.subscription;
        await sub.save();
      } else {
        // Create it
        await this.create({
          currentPeriodEnd: new Date(),
          planId: subPlan.id,
          pendingPlanId: freePlan.id,
          provider: SubscriptionUserProvider.STRIPE,
          providerCustomerId: stripeEvent?.customer,
          providerSubId: stripeEvent?.subscription,
          status: SubscriptionUserStatus.CANCELLED,
          userId: userId,
        });
      }

      // Todo create a history
      return;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // Called from stripe webhook
  // customer.subscription.created
  async onCustomerSubscriptionCreated(stripeEvent: any): Promise<void> {
    try {
      const userId = stripeEvent?.metadata?.user_id;
      const freePlan = await SubscriptionPlan.findOne({
        where: { code: "free" },
      });
      const planCode = stripeEvent?.plan?.id;
      const subPlan: SubscriptionPlan | null = await SubscriptionPlan.findOne({
        where: { code: planCode },
      });
      if (!subPlan) throw new Error("Error getting plan");
      if (!userId) throw new Error("error extracting userId");
      if (!freePlan) throw new Error("Error getting pending plan");
      if (!planCode) throw new Error("Error extracting planCode");

      let sub = await SubscriptionUser.findOne({
        where: { userId, planId: subPlan.id },
      });

      const stripeCustomerId = stripeEvent?.customer;
      const subId = stripeEvent?.id;
      const periodEnd = new Date(
        stripeEvent?.items?.data?.[0]?.current_period_end * 1000,
      );
      let status = stripeEvent?.status;
      if (
        !Object.values(SubscriptionUserStatus).includes(stripeEvent?.status)
      ) {
        status = SubscriptionUserStatus.CANCELLED;
      }

      // Extend it
      if (sub) {
        sub.currentPeriodEnd = periodEnd;
        sub.status = status;
        sub.provider = SubscriptionUserProvider.STRIPE;
        sub.providerCustomerId = stripeCustomerId;
        sub.providerSubId = subId;
        sub.pendingPlanId = freePlan.id;
        await sub.save();
      } else {
        // new
        await this.create({
          currentPeriodEnd: periodEnd,
          planId: subPlan.id,
          pendingPlanId: freePlan.id,
          provider: SubscriptionUserProvider.STRIPE,
          providerCustomerId: stripeCustomerId,
          providerSubId: subId,
          status: status,
          userId: userId,
        });
      }

      // TODO create a history
      return;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async onCustomerSubscriptionUpdated(stripeEvent: any): Promise<void> {
    try {
      const userId = stripeEvent?.metadata?.user_id;
      const freePlan = await SubscriptionPlan.findOne({
        where: { code: "free" },
      });
      const planCode = stripeEvent?.plan?.id;
      const subPlan: SubscriptionPlan | null = await SubscriptionPlan.findOne({
        where: { code: planCode },
      });
      if (!subPlan) throw new Error("Error getting plan");
      if (!userId) throw new Error("error extracting userId");
      if (!freePlan) throw new Error("Error getting pending plan");
      if (!planCode) throw new Error("Error extracting planCode");

      let sub = await SubscriptionUser.findOne({
        where: { userId, planId: subPlan.id },
      });

      const stripeCustomerId = stripeEvent?.customer;
      const subId = stripeEvent?.id;
      const periodEnd = new Date(
        stripeEvent?.items?.data?.[0]?.current_period_end * 1000,
      );
      let status = stripeEvent?.status;
      if (
        !Object.values(SubscriptionUserStatus).includes(stripeEvent?.status)
      ) {
        status = SubscriptionUserStatus.CANCELLED;
      }

      // Triggered by cancelling from user
      // Tripe sends an update says sub is active but will be cancelled at the end of the period
      // In our platform, we says it's cancelled
      if (
        stripeEvent?.status === "active" &&
        stripeEvent?.cancel_at_period_end
      ) {
        status = SubscriptionUserStatus.CANCELLED;
      }

      // Extend it
      if (sub) {
        sub.currentPeriodEnd = periodEnd;
        sub.status = status;
        sub.provider = SubscriptionUserProvider.STRIPE;
        sub.providerCustomerId = stripeCustomerId;
        sub.providerSubId = subId;
        sub.pendingPlanId = freePlan.id;
        await sub.save();
      } else {
        // new
        await this.create({
          currentPeriodEnd: periodEnd,
          planId: subPlan.id,
          pendingPlanId: freePlan.id,
          provider: SubscriptionUserProvider.STRIPE,
          providerCustomerId: stripeCustomerId,
          providerSubId: subId,
          status: status,
          userId: userId,
        });
      }
      return;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async onCustomerSubscriptionDeleted(stripeEvent: any): Promise<void> {
    try {
      await this.onCustomerSubscriptionUpdated(stripeEvent);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async cancelAllPlan(userId: string): Promise<void> {
    try {
      const plans = await SubscriptionPlan.findAll({ raw: true });
      await Promise.all(plans.map((p) => this.cancelPlan(userId, p.id)));
      return;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async cancelPlan(userId: string, planId: number): Promise<void> {
    try {
      const sub = await SubscriptionUser.findOne({ where: { userId, planId } });
      if (sub) {
        sub.status = SubscriptionUserStatus.CANCELLED;
        await sub?.save();
      }

      return;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async isCurrentPlanValid(userId: string) {
    try {
      const su = await SubscriptionUser.findOne({ where: { userId } });
      if (!su) return false;
      let valid = true;
      if (
        su.status !== SubscriptionUserStatus.ACTIVE &&
        su.status !== SubscriptionUserStatus.TRIALING
      )
        valid = false;
      return valid;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async assignFreePlan(userId: string): Promise<SubscriptionUser> {
    try {
      const user = await (User as any)?.findByPk(userId);
      if (!user) throw newError(ErrorEnum.NotFound);

      const freePlan = await SubscriptionPlan.findOne({
        where: {
          price: "free",
        },
      });

      if (!freePlan) throw newError(ErrorEnum.NotFound);

      const sub = await this.create({
        userId,
        planId: freePlan.id,
        status: SubscriptionUserStatus.ACTIVE,
        provider: SubscriptionUserProvider.MANUAL,
        providerCustomerId: "USER_TRIGGER",
        providerSubId: "USER_TRIGGER",
        currentPeriodEnd: new Date("2100-12-31 00:00:00"),
        pendingPlanId: freePlan.id,
      });
      return sub;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
