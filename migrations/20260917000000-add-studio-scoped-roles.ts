"use strict";

import { randomUUID } from "node:crypto";
import { DataTypes, QueryInterface, Sequelize } from "sequelize";
import { StudioPermission } from "../src/modules/studio-role/studio-permission.js";

const defaultPermissions: Record<string, string[]> = {
  employee: [
    StudioPermission.BOOKING_READ,
    StudioPermission.EMPLOYEE_INFO_READ,
    StudioPermission.EMPLOYEE_ROLE_READ,
  ],
};

export async function up(queryInterface: QueryInterface, sequelize: Sequelize) {
  await queryInterface.createTable("studio_role", {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    studioId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      references: { model: "studio", key: "id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    name: { type: DataTypes.STRING(100), allowNull: false },
    slug: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    isDefault: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    isSystem: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    createdAt: { type: DataTypes.DATE, allowNull: false },
    updatedAt: { type: DataTypes.DATE, allowNull: false },
  });

  await queryInterface.addIndex("studio_role", ["studioId", "slug"], {
    unique: true,
    name: "studio_role_studio_slug_unique",
  });

  await queryInterface.createTable("studio_role_permission", {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    studioRoleId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "studio_role", key: "id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    permissionKey: { type: DataTypes.STRING(150), allowNull: false },
    granted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    createdAt: { type: DataTypes.DATE, allowNull: false },
    updatedAt: { type: DataTypes.DATE, allowNull: false },
  });

  await queryInterface.addIndex(
    "studio_role_permission",
    ["studioRoleId", "permissionKey"],
    { unique: true, name: "studio_role_permission_unique" },
  );

  await queryInterface.addColumn("studio_employee", "studioRoleId", {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: "studio_role", key: "id" },
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });

  const [studios] = await queryInterface.sequelize.query(
    "SELECT id FROM studio",
  );
  const now = new Date();
  const roles = (studios as { id: string }[]).flatMap(({ id: studioId }) =>
    Object.keys(defaultPermissions).map((slug) => ({
      id: randomUUID(),
      studioId,
      name: slug.charAt(0).toUpperCase() + slug.slice(1),
      slug,
      description: `Default ${slug} role`,
      isDefault: slug === "employee",
      isSystem: false,
      createdAt: now,
      updatedAt: now,
    })),
  );

  if (roles.length) {
    await queryInterface.bulkInsert("studio_role", roles);
    await queryInterface.bulkInsert(
      "studio_role_permission",
      roles.flatMap((role) =>
        (defaultPermissions[role.slug] ?? []).map((permissionKey) => ({
          id: randomUUID(),
          studioRoleId: role.id,
          permissionKey,
          granted: true,
          createdAt: now,
          updatedAt: now,
        })),
      ),
    );

    for (const slug of Object.keys(defaultPermissions)) {
      await queryInterface.sequelize.query(
        `UPDATE studio_employee se
         INNER JOIN studio_role sr ON sr.studioId = se.studioId AND sr.slug = :slug
         SET se.studioRoleId = sr.id
         WHERE se.role = :slug`,
        { replacements: { slug } },
      );
    }
  }
}

export async function down(queryInterface: QueryInterface) {
  await queryInterface.removeColumn("studio_employee", "studioRoleId");
  await queryInterface.dropTable("studio_role_permission");
  await queryInterface.dropTable("studio_role");
}
