import { DataTypes } from "sequelize";
import {  PaymentType, User } from "../../db/model_registry.js";
import { Studio } from "../../src/modules/studio/studio_model.js";
import { Booking } from "../../src/modules/booking/booking_model.js";

export function definePayment(sequelize) {
  return sequelize.define(
    "Payment",
    {
      id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
      },
      bookingId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: Booking,
          key: "id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      customerId: {
        type: DataTypes.CHAR(36),
        allowNull: true,
        references: {
          model: User,
          key: "id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      studioId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: Studio,
          key: "id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      paymentTypeId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: PaymentType,
          key: "id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      thirdPartyReference: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      amount: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      status: {
        type: DataTypes.ENUM("open", "pending", "fail", "complete"),
        allowNull: false,
        defaultValue: "open",
      },
    },
    {
      tableName: "payment",
      timestamps: true,
    },
  );
}
