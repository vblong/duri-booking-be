import { DataTypes } from "sequelize";

export function defineStudio(sequelize) {
  return sequelize.define(
    "Studio",
    {
      id: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
      },
      name: DataTypes.STRING,
      description: DataTypes.TEXT,
      street: DataTypes.STRING,
      streetNumber: DataTypes.STRING,
      postalCode: DataTypes.STRING,
      email: {
        type: DataTypes.STRING,
        unique: true,
      },
      phone: DataTypes.STRING,
      image: DataTypes.TEXT,
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      createdBy: DataTypes.CHAR(36),
    },
    {
      tableName: "studio",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
    }
  );
}
