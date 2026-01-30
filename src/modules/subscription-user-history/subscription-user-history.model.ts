import { DataTypes, Model, Optional, Sequelize } from "sequelize";
import {
  SubscriptionUserProvider,
  SubscriptionUserStatus,
} from "../subscription-user/subscription-user.model.js";

export enum SubscriptionUserHistoryEndReason {
  CANCELLED_BY_USER = "cancelled_by_user",
  PAYMENT_FAILED = "payment_failed",
  EXPIRED = "expired",
  UPGRADED = "upgraded",
  DOWNGRADED = "downgraded",
  ADMIN = "admin",
}

export interface SubscriptionUserHistoryAttributes {
  id: number;
  userId: string;
  planId: number;
  provider: SubscriptionUserProvider;
  providerCustomerId: string;
  providerSubId: string;
  status: SubscriptionUserStatus;
  startedAt: Date;
  endedAt: Date;
  endedReason: SubscriptionUserHistoryEndReason;
  createdAt?: Date;
  updatedAt?: Date;
  updatedBy?: string;
}

export type SubscriptionUserHistoryCreationAttributes = Optional<
  SubscriptionUserHistoryAttributes,
  "id" | "createdAt" | "updatedAt" | "updatedBy"
>;

export class SubscriptionUserHistory
  extends Model<
    SubscriptionUserHistoryAttributes,
    SubscriptionUserHistoryCreationAttributes
  >
  implements SubscriptionUserHistoryAttributes
{
  declare id: number;
  declare userId: string;
  declare planId: number;
  declare provider: SubscriptionUserProvider;
  declare providerCustomerId: string;
  declare providerSubId: string;
  declare status: SubscriptionUserStatus;
  declare startedAt: Date;
  declare endedAt: Date;
  declare endedReason: SubscriptionUserHistoryEndReason;
  declare createdAt?: Date;
  declare updatedAt?: Date;
  declare updatedBy?: string;
}

export function defineSubscriptionUserHistory(sequelize: Sequelize) {
  return SubscriptionUserHistory.init(
    {
      id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.CHAR(36),
        references: {
          model: "user",
          key: "id",
        },
      },
      planId: {
        type: DataTypes.BIGINT,
        references: {
          model: "subscription_plan",
          key: "id",
        },
      },
      provider: {
        type: DataTypes.ENUM(...Object.values(SubscriptionUserProvider)),
        allowNull: false,
      },
      providerCustomerId: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      providerSubId: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM(...Object.values(SubscriptionUserStatus)),
        allowNull: false,
      },
      startedAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      endedAt: { type: DataTypes.DATE, allowNull: true },

      endedReason: {
        type: DataTypes.ENUM(
          ...Object.values(SubscriptionUserHistoryEndReason),
        ),
        allowNull: false,
      },
      updatedBy: {
        type: DataTypes.CHAR(36),
        references: {
          model: "user",
          key: "id",
        },
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "SubscriptionUserHistory",
      tableName: "subscription_user_history",
      timestamps: true,
    },
  );
}
