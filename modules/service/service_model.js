import { DataTypes } from "sequelize";

export function defineService(sequelize) {
  return sequelize.define(
    "Service",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: { type: DataTypes.STRING, allowNull: false },
      description: { type: DataTypes.TEXT },
      image: { type: DataTypes.STRING },
      price: { type: DataTypes.FLOAT, allowNull: false },
      durationInMinutes: { type: DataTypes.INTEGER, allowNull: false },
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36), allowNull: false },
      serviceGroupId: { type: DataTypes.CHAR(36), allowNull: false },
      enabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      internal: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: "service",
      timestamps: true,
    }
  );
}
