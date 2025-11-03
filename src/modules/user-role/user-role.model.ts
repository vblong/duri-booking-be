import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface UserRoleAttributes {
  userId: string;
  roleId: string;
  createdBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type UserRoleCreationAttributes = Optional<
  UserRoleAttributes,
  "createdBy" | "createdAt" | "updatedAt"
>;

export class UserRole
  extends Model<UserRoleAttributes, UserRoleCreationAttributes>
  implements UserRoleAttributes
{
  declare userId: string;
  declare roleId: string;
  declare createdBy?: string;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineUserRole(sequelize: Sequelize) {
  return UserRole.init(
    {
      roleId: {
        type: DataTypes.UUID,
        allowNull: false,
        primaryKey: true,
        references: {
          model: "role",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      userId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        allowNull: false,
        references: {
          model: "user",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
    },
    {
      sequelize,
      tableName: "user_role",
      modelName: "YserRole",
      timestamps: true,
    }
  );
}
