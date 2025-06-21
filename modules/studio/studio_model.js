import { DataTypes } from "sequelize";

export function defineStudio(sequelize) {
  return sequelize.define(
    "Studio",
    {
      id: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
      },
      name: { type: DataTypes.STRING, allowNull: false },
      description: { type: DataTypes.TEXT },
      street: { type: DataTypes.STRING },
      streetNumber: { type: DataTypes.STRING },
      postalCode: { type: DataTypes.STRING },
      email: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false,
      },
      phone: { type: DataTypes.STRING, allowNull: false },
      image: { type: DataTypes.TEXT },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36), allowNull: false },
    },
    {
      tableName: "studio",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
    }
  );
}
