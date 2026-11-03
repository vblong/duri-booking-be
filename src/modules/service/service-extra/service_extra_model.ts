import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ServiceExtraAttributes {
  id: string;
  name: string;
  description: string;
  image: string;
  price: number;
  durationInMinutes: number;
  sortOrder: number;
  createdBy: string;
  serviceId: string;
  enabled: boolean;
  internal: boolean;
}

export type ServiceExtraCreationAttributes = Optional<
  ServiceExtraAttributes,
  "enabled" | "internal" | "sortOrder"
>;

export class ServiceExtra
  extends Model<ServiceExtraAttributes, ServiceExtraCreationAttributes>
  implements ServiceExtraAttributes {
  declare id: string;
  declare name: string;
  declare description: string;
  declare image: string;
  declare price: number;
  declare durationInMinutes: number;
  declare sortOrder: number;
  declare createdBy: string;
  declare serviceId: string;
  declare enabled: boolean;
  declare internal: boolean;
}

export function defineServiceExtra(sequelize: Sequelize) {
  return ServiceExtra.init(
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
      },
      name: { type: DataTypes.TEXT, allowNull: false },
      description: { type: DataTypes.TEXT },
      image: { type: DataTypes.TEXT },
      price: { type: DataTypes.FLOAT, allowNull: false },
      durationInMinutes: { type: DataTypes.INTEGER, allowNull: false },
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdBy: { type: DataTypes.CHAR(36) },
      serviceId: { type: DataTypes.CHAR(36), allowNull: false },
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
    },
    {
      sequelize,
      modelName: "ServiceExtra",
      tableName: "serviceExtra",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
    },
  );
}
