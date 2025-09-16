import { DataTypes } from "sequelize";

export function defineServiceEmployee(sequelize) {
  return sequelize.define(
    "ServiceEmployee",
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
      serviceId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: "service",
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
      tableName: "service_employee",
      timestamps: true,
    }
  );
}
