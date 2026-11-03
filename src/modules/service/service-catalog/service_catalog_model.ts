import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ServiceCatalogAttributes {
  id: string;
  name: string;
  image: string;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  studioId: string;
}

export type ServiceCatalogCreationAttributes = Optional<
  ServiceCatalogAttributes,
  "id" | "sortOrder" | "createdAt" | "updatedAt"
>;

export class ServiceCatalog
  extends Model<ServiceCatalogAttributes, ServiceCatalogCreationAttributes>
  implements ServiceCatalogAttributes {
  declare id: string;
  declare name: string;
  declare image: string;
  declare sortOrder: number;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare createdBy: string;
  declare studioId: string;
}

export function defineServiceCatalog(sequelize: Sequelize) {
  return ServiceCatalog.init(
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: DataTypes.STRING,
      image: DataTypes.STRING,
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      createdBy: DataTypes.CHAR(36),
      studioId: DataTypes.CHAR(36),
    },
    {
      sequelize,
      modelName: "ServiceCatalog",
      tableName: "serviceCatalog",
      timestamps: true,
      indexes: [{ fields: ["id"] }],
    },
  );
}
