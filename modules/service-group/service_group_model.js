import { DataTypes } from "sequelize";

export function defineServiceGroup(sequelize) {
  return sequelize.define(
    "ServiceGroup",
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      name: { type: DataTypes.STRING },
      description: { type: DataTypes.TEXT },
      image: { type: DataTypes.STRING },
      sortOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36) },
      serviceCatalogId: { type: DataTypes.CHAR(36) },
    },
    {
      tableName: "serviceGroup",
      timestamps: true,
    }
  );
}
