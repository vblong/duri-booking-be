import { DataTypes } from "sequelize";

export function defineServiceExtraEmployee(sequelize) {
  return sequelize.define(
    "ServiceExtraEmployee",
    {
      employeeId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: "user",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      serviceExtraId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: "serviceExtra",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      durationInMinutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      price: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    {
      tableName: "serviceExtra_employee",
      timestamps: true,
    }
  );
}
