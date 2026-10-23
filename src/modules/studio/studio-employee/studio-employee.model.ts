import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum StudioEmployeeRole {
  OWNER = "owner",
  MANAGER = "manager",
  EMPLOYEE = "employee",
  OBSERVER = "observer",
}

export interface StudioEmployeeAttributes {
  id: string;
  studioId: string;
  employeeId: string;
  studioRoleId?: string | null;
  role: StudioEmployeeRole;
  alias?: string | null;
  description?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type StudioEmployeeCreationAttributes = Optional<
  StudioEmployeeAttributes,
  "id" | "role" | "alias" | "description" | "createdAt" | "updatedAt"
>;

export class StudioEmployee
  extends Model<StudioEmployeeAttributes, StudioEmployeeCreationAttributes>
  implements StudioEmployeeAttributes
{
  declare id: string;
  declare studioId: string;
  declare employeeId: string;
  declare studioRoleId?: string | null;
  declare role: StudioEmployeeRole;
  declare alias?: string | null;
  declare description?: string | null;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineStudioEmployee(sequelize: Sequelize) {
  return StudioEmployee.init(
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
          model: "studio",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      employeeId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: "user",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      studioRoleId: {
        type: DataTypes.UUID,
        allowNull: true,
        references: { model: "studio_role", key: "id" },
        onDelete: "SET NULL",
        onUpdate: "CASCADE",
      },
      role: {
        type: DataTypes.ENUM(...Object.values(StudioEmployeeRole)),
        allowNull: false,
        defaultValue: StudioEmployeeRole.EMPLOYEE,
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
    {
      sequelize,
      modelName: "StudioEmployee",
      tableName: "studio_employee",
      timestamps: true,
      indexes: [{ fields: ["id"] }],
    }
  );
}
