import { DataTypes, Model, Optional, Sequelize } from "sequelize";

/**
 * Temporary support access of an account (global role "moderator") to a studio.
 *
 * This is a state table, not an audit table: revoking or expiring an access
 * hard-deletes the row. The actual membership lives in `studio_employee` (with
 * studioRoleId pointing at the reserved "duri-support" role).
 */
export interface StudioSupportAccessAttributes {
  id: string;
  studioId: string;
  userId: string;
  studioRoleId: string;
  grantedBy?: string | null;
  expiresAt: Date;
  note?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type StudioSupportAccessCreationAttributes = Optional<
  StudioSupportAccessAttributes,
  "id" | "grantedBy" | "note" | "createdAt" | "updatedAt"
>;

export class StudioSupportAccess
  extends Model<
    StudioSupportAccessAttributes,
    StudioSupportAccessCreationAttributes
  >
  implements StudioSupportAccessAttributes
{
  declare id: string;
  declare studioId: string;
  declare userId: string;
  declare studioRoleId: string;
  declare grantedBy?: string | null;
  declare expiresAt: Date;
  declare note?: string | null;
  declare createdAt?: Date;
  declare updatedAt?: Date;

  isExpired(now: Date = new Date()): boolean {
    return this.expiresAt.getTime() <= now.getTime();
  }
}

export function defineStudioSupportAccess(sequelize: Sequelize) {
  return StudioSupportAccess.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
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
    },
    {
      sequelize,
      modelName: "StudioSupportAccess",
      tableName: "studio_support_access",
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["studioId", "userId"],
          name: "uq_support_access_studio_user",
        },
        {
          fields: ["expiresAt"],
          name: "idx_support_access_expires_at",
        },
      ],
    },
  );
}
