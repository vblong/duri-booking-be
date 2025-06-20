import { DataTypes } from "sequelize";

export function defineServiceExtra(sequelize) {
  return sequelize.define(
    "ServiceExtra",
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
      },
      name: { type: DataTypes.TEXT, allowNull: false },
      description: { type: DataTypes.TEXT },
      image: { type: DataTypes.TEXT },
      price: { type: DataTypes.FLOAT, allowNull: false },
      durationInMinutes: { type: DataTypes.INTEGER, allowNull: false },
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdBy: { type: DataTypes.CHAR(36) },
      serviceId: { type: DataTypes.CHAR(36), allowNull: false },
    },
    {
      tableName: "serviceExtra",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
    }
  );
}
