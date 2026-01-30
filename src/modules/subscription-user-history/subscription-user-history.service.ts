import {
  SubscriptionUserProvider,
  SubscriptionUserStatus,
} from "../subscription-user/subscription-user.model.js";
import {
  SubscriptionUserHistory,
  SubscriptionUserHistoryEndReason,
} from "./subscription-user-history.model.js";

export interface SubscriptionUserHistoryInput {
  userId: string;
  planId: number;
  provider: SubscriptionUserProvider;
  providerCustomerId: string;
  providerSubId: string;
  status: SubscriptionUserStatus;
  startedAt: Date;
  endedAt: Date;
  endedReason: SubscriptionUserHistoryEndReason;
  updatedBy?: string;
}

export class SubscriptionUserHistoryService {
  async create(input: SubscriptionUserHistoryInput) {
    try {
      const entry = await SubscriptionUserHistory.create(input);
      return entry;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(id: number, input: SubscriptionUserHistoryInput) {
    try {
      const entry = await SubscriptionUserHistory.findByPk(id);
      if (!entry) throw new Error("Not found");
      entry.planId = input.planId;
      entry.provider = input.provider;
      entry.providerCustomerId = input.providerCustomerId;
      entry.providerSubId = input.providerSubId;
      entry.status = input.status;
      entry.startedAt = input.startedAt;
      entry.endedAt = input.endedAt;
      entry.endedReason = input.endedReason;
      await entry.save();
      return entry;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: number) {
    try {
      const entry = await SubscriptionUserHistory.findByPk(id);
      if (!entry) throw new Error("Not found");
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
