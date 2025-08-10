import { DataTypes } from "sequelize";
import { PaymentType, Studio } from "../../db/model_registry.js";

export function definePaymentStudio(sequelize) {
  return sequelize.define(
    "PaymentStudio",
    {
      paymentTypeId: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        references: {
          model: PaymentType,
          key: "id",
        },
      },
      studioId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: Studio,
          key: "id",
        },
      },
      metaData: {
        type: DataTypes.STRING,
      },
      enable: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
    },
    {
      tableName: "payment_studio",
      timestamps: true,
    }
  );
}
