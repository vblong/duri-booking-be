import { DataTypes } from "sequelize";
import { BookingType } from "../../src/modules/booking-type/booking-type.model.js";

export function defineBooking(sequelize) {
  return sequelize.define(
    "Booking",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      customerId: {
        type: DataTypes.BIGINT,
        allowNull: true,
        references: {
          model: "customer",
          key: "id",
        },
        onDelete: "SET NULL",
      },
      customerName: DataTypes.STRING,
      customerEmail: DataTypes.STRING,
      customerPhone: DataTypes.STRING,
      customerNotes: DataTypes.TEXT,
      bookingTime: {
        type: DataTypes.DATE,
      },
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
      enabled: { type: DataTypes.BOOLEAN, defaultValue: true }, // deprecated
      bookingTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: BookingType,
          key: "id",
        },
        onDelete: "CASCADE",
      },
      dynamicEmployee: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "dynamic_employee",
      },
      language: {
        type: DataTypes.CHAR(5),
        allowNull: false,
        defaultValue: "de",
      },
      cancellationReason: {
        type: DataTypes.ENUM(
          "price",
          "schedule_conflict",
          "found_alternative",
          "no_longer_needed",
          "other",
        ),
        allowNull: true,
      },
      cancellationNote: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      agree_newsletter: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: "booking",
      timestamps: true,
      version: true,
    },
  );
}
