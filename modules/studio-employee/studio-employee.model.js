import { DataTypes } from "sequelize";
import { Studio, User } from "../../db/model_registry.js";

export function defineStudioEmployee(sequelize) {
  return sequelize.define(
    "StudioEmployee",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        allowNull: false,
        primaryKey: true,
      },
      studioId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: Studio,
          key: "id",
        },
        onDelete: "CASCADE",
      },
      employeeId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: User,
          key: "id",
        },
        onDelete: "CASCADE",
      },
      studioRoleId: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
          model: "studio_role",
          key: "id",
        },
        onDelete: "SET NULL",
        onUpdate: "CASCADE",
      },
      role: {
        type: DataTypes.ENUM("owner", "manager", "employee", "observer"),
        allowNull: false,
        defaultValue: "employee",
      },
      alias: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      description: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    },
    { tableName: "studio_employee", timestamps: true }
  );
}
