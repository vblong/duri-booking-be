import { DataTypes } from "sequelize";

export function defineServiceGroup(sequelize) {
  return sequelize.define(
    "ServiceGroup",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: DataTypes.STRING,
      description: DataTypes.TEXT,
      image: DataTypes.STRING,
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      createdBy: DataTypes.CHAR(36),
      serviceCatalogId: DataTypes.CHAR(36),
    },
    {
      tableName: "serviceGroup",
      timestamps: true,
    }
  );
}
