import { DataTypes } from "sequelize";

export function defineUser(sequelize) {
  return sequelize.define(
    "User",
    {
      id: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
      },
      name: DataTypes.STRING,
      address: DataTypes.STRING,
      email: {
        type: DataTypes.STRING,
        unique: true,
      },
      phoneNumber: DataTypes.STRING,
      image: DataTypes.STRING,
      description: DataTypes.TEXT,
      password: DataTypes.STRING,
      role: {
        type: DataTypes.ENUM("admin", "customer", "employee", "manager"),
        defaultValue: "customer",
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      tableName: "user",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
    }
  );
}
