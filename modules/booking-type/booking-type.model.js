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
    },
    {
      tableName: "booking_type",
      timestamps: true,
    }
  );
}
