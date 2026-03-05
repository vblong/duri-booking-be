import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ResourceAttributes {
  id: number;
  name: string;
  studioId: string;
  quantity: number;
}

export type ResourceCreationAttributes = Optional<ResourceAttributes, "id">;

export class Resource
  extends Model<ResourceAttributes, ResourceCreationAttributes>
  implements ResourceAttributes {
  declare id: number;
  declare name: string;
  declare studioId: string;
  declare quantity: number;
}

export function defineResource(sequelize: Sequelize) {
  return Resource.init(
    {
      id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      studioId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: "studio",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      quantity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1
      }
    },
    {
      sequelize,
      tableName: "resource",
      modelName: "Resource",
    },
  );
}
