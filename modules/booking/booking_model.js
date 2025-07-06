import { DataTypes } from "sequelize";

export function defineBooking(sequelize) {
  return sequelize.define(
    "Booking",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      customerId: DataTypes.CHAR(36),
      customerName: DataTypes.STRING,
      customerEmail: DataTypes.STRING,
      customerPhone: DataTypes.STRING,
      customerNotes: DataTypes.TEXT,
      bookingTime: DataTypes.DATE,
      bookingEndTime: { type: DataTypes.DATE },
      bookingDurationInMinutes: DataTypes.INTEGER,
      bookingTotalPrice: DataTypes.INTEGER,
      paymentType: DataTypes.STRING,
      paymentStatus: DataTypes.ENUM("open", "pending", "error", "complete"),
      status: {
        type: DataTypes.ENUM("open", "cancel"),
        defaultValue: "open",
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      createdBy: DataTypes.CHAR(36),
      employeeId: DataTypes.CHAR(36),
      enabled: { type: DataTypes.BOOLEAN, defaultValue: true },
    },
    {
      tableName: "booking",
      timestamps: true,
    }
  );
}
