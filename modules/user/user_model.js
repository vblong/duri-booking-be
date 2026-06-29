import { DataTypes } from "sequelize";

export function defineUser(sequelize) {
  return sequelize.define(
    "User",
    {
      id: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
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
      emailVerified: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "email_verified",
      },
      language: {
        type: DataTypes.CHAR(5),
        allowNull: false,
        defaultValue: "de",
      },
      deleted_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      deletion_reason: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
    },
    {
      tableName: "user",
      timestamps: true,
      updatedAt: "updatedAt",
      createdAt: "createdAt",
      defaultScope: {
        attributes: {
          exclude: ["password", "createdAt", "updatedAt"],
        },
      },
      scopes: {
        withPassword: { attributes: { exclude: ["createdAt", "updatedAt"] } },
        withEmail: {
          attributes: { exclude: ["password", "createdAt", "updatedAt"] },
        },
      },
    },
  );
}

/**
 * USAGE EXAMPLE 
  // Default: password, createdAt, updatedAt excluded
const users = await User.findAll();

// Include password explicitly
const usersWithPassword = await User.scope("withPassword").findAll();

// Show email explicitly (but still exclude password & timestamps)
const usersWithEmail = await User.scope("withEmail").findAll();

 */
