import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface RoleAttributes {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  isSystem: boolean;
  level: number;
  default: boolean;
  createdBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type RoleCreationAttributes = Optional<
  RoleAttributes,
  | "id"
  | "slug"
  | "description"
  | "default"
  | "createdAt"
  | "createdBy"
  | "isSystem"
  | "level"
  | "updatedAt"
>;

export class Role
  extends Model<RoleAttributes, RoleCreationAttributes>
  implements RoleAttributes
{
  declare id: string;
  declare name: string;
  declare slug?: string;
  declare description?: string;
  declare isSystem: boolean;
  declare level: number;
  declare default: boolean;
  declare createdBy?: string;
  declare createdAt?: Date;
  declare updatedAt?: Date;

  isDefault(): boolean {
    return this.default;
  }
}

export function defineRole(sequelize: Sequelize) {
  return Role.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      isSystem: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
      },
      level: {
        type: DataTypes.INTEGER,
        defaultValue: 1,
        allowNull: false,
      },
      default: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      slug: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "Role",
      tableName: "role",
      timestamps: true,
    }
  );
}
