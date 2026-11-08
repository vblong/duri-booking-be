import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ServiceAttributes {
  id: string;
  name: string;
  description: string;
  image: string;
  price: number;
  durationInMinutes: number;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  serviceGroupId: string;
  enabled: boolean;
  internal: boolean;
  color: string | null;
}

export type ServiceCreationAttributes = Optional<
  ServiceAttributes,
  "createdAt" | "updatedAt" | "enabled" | "image" | "internal" | "color"
>;

export class Service
  extends Model<ServiceAttributes, ServiceCreationAttributes>
  implements ServiceAttributes {
  declare id: string;
  declare name: string;
  declare description: string;
  declare image: string;
  declare price: number;
  declare durationInMinutes: number;
  declare sortOrder: number;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare createdBy: string;
  declare serviceGroupId: string;
  declare enabled: boolean;
  declare internal: boolean;
  declare color: string | null;
}

export function defineService(sequelize: Sequelize) {
  return Service.init(
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: { type: DataTypes.STRING, allowNull: false },
      description: { type: DataTypes.TEXT },
      image: { type: DataTypes.STRING },
      price: { type: DataTypes.FLOAT, allowNull: false },
      durationInMinutes: { type: DataTypes.INTEGER, allowNull: false },
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36), allowNull: false },
      serviceGroupId: { type: DataTypes.CHAR(36), allowNull: false },
      enabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      internal: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      color: { type: DataTypes.STRING(9), allowNull: true },
    },
    {
      sequelize,
      modelName: "Service",
      tableName: "service",
      timestamps: true,
      indexes: [{ fields: ["id", "serviceGroupId"] }],
    },
  );
}
