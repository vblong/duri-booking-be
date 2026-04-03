import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface StudioSettingAttributes {
  id: string;
  studioId: string;
  key: string;
  value: string;
  isPrivate: boolean;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export type StudioSettingCreationAttributes = Optional<
  StudioSettingAttributes,
  "id" | "createdAt" | "updatedAt" | "updatedBy"
>;

export class StudioSetting
  extends Model<StudioSettingAttributes, StudioSettingCreationAttributes>
  implements StudioSettingAttributes {
  declare id: string;
  declare studioId: string;
  declare key: string;
  declare value: string;
  declare isPrivate: boolean;
  declare updatedBy?: string;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineStudioSetting(sequelize: Sequelize) {
  return StudioSetting.init(
    {
      id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
      },
      key: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      value: {
        type: DataTypes.JSON,
        allowNull: false,
        defaultValue: {},
        set(value) {
          if (typeof value === "string") {
            this.setDataValue("value", value);
          } else {
            this.setDataValue("value", JSON.stringify(value));
          }
        },
        get() {
          const raw = this.getDataValue("value");
          if (typeof raw === "string") {
            try {
              return JSON.parse(raw);
            } catch {
              return raw;
            }
          }

          return raw;
        },
      },
      isPrivate: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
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
      updatedBy: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: "user",
          key: "id",
        },
      },
    },
    {
      sequelize,
      tableName: "studio_setting",
      modelName: "StudioSetting",
      timestamps: true,
    },
  );
}
