import { where } from "sequelize";
import { Studio } from "../../../db/model_registry.js";
import { SubscriptionPlan } from "../subscription-plan/subscription-plan.model.js";
import {
  SubscriptionUser,
  SubscriptionUserProvider,
  SubscriptionUserStatus,
} from "./subscription-user.model.js";
import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { StudioEmployee } from "../studio-employee/studio-employee.model.js";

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

  async isNumEmployeesMax(userId: string, studioId: string): Promise<boolean> {
    try {
      const plan: SubscriptionPlan | null = await this.getCurrentPlan(userId);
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

  // Called from stripe webhook
  async createExtendFromStripe(stripeEvent: any): Promise<void> {
    try {
      const userId = stripeEvent?.metadata?.user_id;
      if (!userId) throw new Error("error extracting userId");
      const su = await SubscriptionUser.findOne({ where: { userId } });
      const planCode = stripeEvent?.plan?.id;
      const stripeCustomerId = stripeEvent?.customer;
      const subId = stripeEvent?.id;
      const periodEnd = new Date(
        stripeEvent?.items?.data?.[0]?.current_period_end * 1000,
      );

      // Extend it
      if (su) {
        su.currentPeriodEnd = periodEnd;
        su.status = SubscriptionUserStatus.ACTIVE;
        su.provider = SubscriptionUserProvider.STRIPE;
        su.providerCustomerId = stripeCustomerId;
        su.providerSubId = subId;
        su.pendingPlanId = 9;
        await su.save();
      } else {
        // new
        const subPlan: SubscriptionPlan | null = await SubscriptionPlan.findOne(
          {
            where: { code: planCode },
          },
        );
        if (!subPlan) throw new Error("Error getting plan");
        const newSub = await this.create({
          currentPeriodEnd: periodEnd,
          planId: subPlan.id,
          pendingPlanId: 9,
          provider: SubscriptionUserProvider.STRIPE,
          providerCustomerId: stripeCustomerId,
          providerSubId: subId,
          status: SubscriptionUserStatus.ACTIVE,
          userId: userId,
        });
      }

      // create a history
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
}
