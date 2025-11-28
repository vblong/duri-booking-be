import { DataTypes } from "sequelize";
import { Studio } from "../../db/model_registry.js";

export function defineBookingType(sequelize) {
  return sequelize.define(
    "BookingType",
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
      tableName: "booking_type",
      timestamps: true,
    }
  );
}
