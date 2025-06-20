import { DataTypes } from "sequelize";

export function defineServiceCatalog(sequelize) {
  return sequelize.define(
    "ServiceCatalog",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: DataTypes.STRING,
      image: DataTypes.STRING,
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      createdBy: DataTypes.CHAR(36),
      studioId: DataTypes.CHAR(36),
    },
    {
      tableName: "serviceCatalog",
      timestamps: true,
    }
  );
}
