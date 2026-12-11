"use strict";

import { DataTypes, QueryInterface, QueryTypes, Sequelize } from "sequelize";

const SUPPORT_ACCESS_TABLE = "studio_support_access";
// Reserved slug of the per-studio role that carries the support permissions.
// Keep in sync with src/modules/support-access/support-access.constants.ts
const SUPPORT_ROLE_SLUG = "duri-support";

/**
 * Support access state table.
 *
 * This is NOT an audit table: revoking or expiring an access hard-deletes the
 * row. It only stores what is required to grant temporary access to an account
 * (moderator) and to know when that access must be removed.
 *
 * studio_employee is intentionally left untouched: its legacy `role` column is
 * deprecated, so the support account is a normal StudioEmployee row whose
 * studioRoleId points to the reserved "duri-support" studio role. The link
 * between the account and the studio is this table.
 */
export async function up(q: QueryInterface, s: Sequelize) {
  // A salon may already have created a role with the reserved slug before this
  // feature existed. Rename it so ensureSupportStudioRole() can never take over
  // (and silently grant full permissions to) a user-created role.
  if (await q.tableExists("studio_role")) {
    const conflictingRoles = (await q.sequelize.query(
      "SELECT id FROM studio_role WHERE slug = :slug",
      {
        replacements: { slug: SUPPORT_ROLE_SLUG },
        type: QueryTypes.SELECT,
      },
    )) as { id: string }[];

    for (const role of conflictingRoles) {
      await q.sequelize.query(
        "UPDATE studio_role SET slug = :newSlug WHERE id = :id",
        {
          replacements: {
            // slug is unique per studio, a short id suffix keeps it unique
            newSlug: `${SUPPORT_ROLE_SLUG}-legacy-${role.id.slice(0, 8)}`,
            id: role.id,
          },
        },
      );
    }
  }

  // sequelize.sync() runs (not awaited) before the migrations and may have
  // already created the table from the model definition, so this must be
  // idempotent.
  if (await q.tableExists(SUPPORT_ACCESS_TABLE)) {
    return;
  }

  await q.createTable(SUPPORT_ACCESS_TABLE, {
    id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
    },
    studioId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      references: { model: "studio", key: "id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    userId: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      references: { model: "user", key: "id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    studioRoleId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "studio_role", key: "id" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
    },
    grantedBy: {
      type: DataTypes.CHAR(36),
      allowNull: true,
      references: { model: "user", key: "id" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    note: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  });

  // Only one active support grant per account per studio. Revoked/expired
  // grants are deleted, so there is no partial-unique-index problem.
  await q.addIndex(SUPPORT_ACCESS_TABLE, ["studioId", "userId"], {
    unique: true,
    name: "uq_support_access_studio_user",
  });

  // Used by the expiry cron.
  await q.addIndex(SUPPORT_ACCESS_TABLE, ["expiresAt"], {
    name: "idx_support_access_expires_at",
  });
}

export async function down(q: QueryInterface) {
  // The slug rename in up() is intentionally not reverted: we cannot know the
  // previous slug reliably, and "*-legacy-*" is harmless.
  if (await q.tableExists(SUPPORT_ACCESS_TABLE)) {
    await q.dropTable(SUPPORT_ACCESS_TABLE);
  }
}
