import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ServiceGroupAttributes {
  id: string;
  name: string;
  description: string;
  image: string;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  serviceCatalogId: string;
}

export type ServiceGroupCreationAttributes = Optional<
  ServiceGroupAttributes,
  "sortOrder" | "createdAt" | "updatedAt"
>;

export class ServiceGroup
  extends Model<ServiceGroupAttributes, ServiceGroupCreationAttributes>
  implements ServiceGroupAttributes {
  declare id: string;
  declare name: string;
  declare description: string;
  declare image: string;
  declare sortOrder: number;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare createdBy: string;
  declare serviceCatalogId: string;
}

export function defineServiceGroup(sequelize: Sequelize) {
  return ServiceGroup.init(
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: { type: DataTypes.STRING },
      description: { type: DataTypes.TEXT },
      image: { type: DataTypes.STRING },
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36) },
      serviceCatalogId: { type: DataTypes.CHAR(36) },
    },
    {
      sequelize,
      modelName: "ServiceGroup",
      tableName: "serviceGroup",
      timestamps: true,
      indexes: [{ fields: ["id", "serviceCatalogId", "createdBy"] }],
    },
  );
}
