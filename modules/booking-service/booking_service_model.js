import { DataTypes } from "sequelize";

export function defineBookingService(sequelize) {
  return sequelize.define(
    "BookingService",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      bookingId: DataTypes.CHAR(36),
      serviceId: DataTypes.CHAR(36),
    },
    {
      tableName: "booking_service",
      timestamps: false,
    }
  );
}
