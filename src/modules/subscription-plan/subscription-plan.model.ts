import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum SubscriptionInterval {
  MONTH = "month",
  YEAR = "year",
}
export interface SubscriptionPlanAttributes {
  id: number;
  code: string; // free, studio_monthly, studio_annual
  name: string;
  price: number; // 0 for free
  currency: string; // EUR/ USD
  interval: SubscriptionInterval; // null for free
  features: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export type SubscriptionPlanCreationAttributes = Optional<
  SubscriptionPlanAttributes,
  "id" | "features" | "createdAt" | "updatedAt"
>;

export class SubscriptionPlan
  extends Model<SubscriptionPlanAttributes, SubscriptionPlanCreationAttributes>
  implements SubscriptionPlanAttributes
{
  declare id: number;
  declare code: string;
  declare name: string;
  declare price: number;
  declare currency: string;
  declare interval: SubscriptionInterval;
  declare features: string;
  declare isActive: boolean;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineSubscriptionPlan(sequelize: Sequelize) {
  return SubscriptionPlan.init(
    {
      id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
      },
      code: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      price: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      currency: {
        type: DataTypes.STRING,
        defaultValue: "EUR",
        allowNull: false,
      },
      interval: {
        type: DataTypes.ENUM(...Object.values(SubscriptionInterval)),
        allowNull: false,
      },
      features: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
    },
    {
      sequelize,
      modelName: "SubscriptionPlan",
      tableName: "subscription_plan",
      timestamps: true,
    },
  );
}
