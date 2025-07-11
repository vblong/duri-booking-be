import { DataTypes } from "sequelize";
import { Booking, Service } from "../../db/model_registry.js";

export function defineBookingService(sequelize) {
  return sequelize.define(
    "BookingService",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      bookingId: {
        type: DataTypes.CHAR(36),
        references: {
          model: Booking,
          key: "id",
        },
      },
      serviceId: {
        type: DataTypes.CHAR(36),
      },
    },
    {
      tableName: "booking_service",
      timestamps: false,
    }
  );
}
