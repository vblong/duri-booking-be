import { DataTypes, Model, Sequelize } from "sequelize";

export interface ServiceResourceAttributes {
  resourceId: number;
  serviceId: number;
  quantity: number;
}

export class ServiceResource
  extends Model<ServiceResourceAttributes>
  implements ServiceResourceAttributes
{
  declare resourceId: number;
  declare serviceId: number;
  declare quantity: number;
}

export function defineServiceResource(sequelize: Sequelize) {
  return ServiceResource.init(
    {
      serviceId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: "service",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      resourceId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        references: {
          model: "resource",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      quantity: {
        type: DataTypes.BIGINT,
        defaultValue: 0,
        allowNull: false,
      },
    },
    {
      sequelize,
      modelName: "ServiceResource",
      tableName: "service_resource",
    },
  );
}
