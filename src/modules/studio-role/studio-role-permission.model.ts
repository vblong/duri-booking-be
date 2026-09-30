import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface StudioRolePermissionAttributes {
  id: string;
  studioRoleId: string;
  permissionKey: string;
  granted: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export type StudioRolePermissionCreationAttributes = Optional<
  StudioRolePermissionAttributes,
  "id" | "granted" | "createdAt" | "updatedAt"
>;

export class StudioRolePermission
  extends Model<
    StudioRolePermissionAttributes,
    StudioRolePermissionCreationAttributes
  >
  implements StudioRolePermissionAttributes
{
  declare id: string;
  declare studioRoleId: string;
  declare permissionKey: string;
  declare granted: boolean;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineStudioRolePermission(sequelize: Sequelize) {
  return StudioRolePermission.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      studioRoleId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: { model: "studio_role", key: "id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      permissionKey: { type: DataTypes.STRING(150), allowNull: false },
      granted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    {
      sequelize,
      modelName: "StudioRolePermission",
      tableName: "studio_role_permission",
      timestamps: true,
      indexes: [{ unique: true, fields: ["studioRoleId", "permissionKey"] }],
    },
  );
}
