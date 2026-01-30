import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum SubscriptionUserStatus {
  TRIALING = "trialing",
  ACTIVE = "active",
  PAST_DUE = "past_due",
  CANCELLED = "cancelled",
}

export enum SubscriptionUserProvider {
  STRIPE = "stripe",
  PAYPAL = "paypal",
  BRAINTREE = "braintree",
  PADDLE = "paddle",
  ADYEN = "adyen",
  MANUAL = "manual",
}

export interface SubscriptionUserAttributes {
  id: number;
  userId: string;
  planId: number;
  status: SubscriptionUserStatus;
  provider: SubscriptionUserProvider;
  providerCustomerId: string;
  providerSubId: string;
  currentPeriodEnd: Date;
  pendingPlanId: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type SubscriptionUserCreationAttributes = Optional<
  SubscriptionUserAttributes,
  "id" | "createdAt" | "updatedAt"
>;

export class SubscriptionUser
  extends Model<SubscriptionUserAttributes, SubscriptionUserCreationAttributes>
  implements SubscriptionUserAttributes
{
  declare id: number;
  declare userId: string;
  declare planId: number;
  declare status: SubscriptionUserStatus;
  declare provider: SubscriptionUserProvider;
  declare providerCustomerId: string;
  declare providerSubId: string;
  declare currentPeriodEnd: Date;
  declare pendingPlanId: number;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineSubscriptionUser(sequelize: Sequelize) {
  return SubscriptionUser.init(
    {
      id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: "user",
          key: "id",
        },
        unique: true,
      },
      planId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        references: {
          model: "subscription_plan",
          key: "id",
        },
      },
      status: {
        type: DataTypes.ENUM(...Object.values(SubscriptionUserStatus)),
        allowNull: false,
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
      currentPeriodEnd: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      pendingPlanId: {
        type: DataTypes.BIGINT,
        references: {
          model: "subscription_plan",
          key: "id",
        },
      },
    },
    {
      sequelize,
      modelName: "SubscriptionUser",
      tableName: "subscription_user",
      timestamps: true,
    },
  );
}
