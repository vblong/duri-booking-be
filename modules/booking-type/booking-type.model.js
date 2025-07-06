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
      studioId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: Studio,
          key: "id",
        },
        onDelete: "CASCADE",
      },
    },
    {
      tableName: "booking_type",
      timestamps: true,
    }
  );
}
