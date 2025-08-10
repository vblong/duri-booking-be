import { DataTypes, INTEGER, Sequelize } from "sequelize";
import { PaymentType } from "../../db/model_registry.js";

export function definePaymentMetadata(sequelize) {
  return sequelize.define(
    "PaymentMetadata",
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      dataType: {
        type: DataTypes.ENUM("INT", "FLOAT", "STRING", "BOOLEAN"),
        defaultValue: "STRING",
      },
      sortOrder: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
      },
      required: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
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
    },
    {
      tableName: "payment_metadata",
      timestamps: true,
    }
  );
}
