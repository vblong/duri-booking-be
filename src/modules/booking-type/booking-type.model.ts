import { DataTypes, Model, Optional, Sequelize } from "sequelize";
import { Studio } from "../studio/studio_model.js";

export interface BookingTypeAttributes {
  id: string;
  name: string;
  flexibleTime: boolean;
  internal: boolean;
  studioId: string;
  default: boolean;
  multi_days: boolean;
  borderColor: string;
  backgroundColor: string;
  fontColor: string;
}

export type BookingTypeCreationAttributes = Optional<
  BookingTypeAttributes,
  "id" | "flexibleTime" | "internal" | "default"
>;

export class BookingType
  extends Model<BookingTypeAttributes, BookingTypeCreationAttributes>
  implements BookingTypeAttributes {
  declare id: string;
  declare name: string;
  declare flexibleTime: boolean;
  declare internal: boolean;
  declare studioId: string;
  declare default: boolean;
  declare multi_days: boolean;
  declare borderColor: string;
  declare backgroundColor: string;
  declare fontColor: string;
}

export function defineBookingType(sequelize: Sequelize) {
  return BookingType.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        allowNull: false,
        primaryKey: true,
      },
      name: { type: DataTypes.STRING },
      flexibleTime: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      internal: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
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
      default: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      multi_days: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      borderColor: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "#3d3d3d",
        field: "border_color",
      },
      backgroundColor: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "#949494",
        field: "background_color",
      },
      fontColor: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "#f7f7f7",
        field: "font_color",
      },
    },
    {
      sequelize,
      modelName: "BookingType",
      tableName: "booking_type",
      timestamps: true,
    },
  );
}
