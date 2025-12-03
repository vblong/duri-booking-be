import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum TokenType {
  PASSWORD_RESET = "password_reset",
  EMAIL_VERIFICATION = "email_verification",
  API_ACCESS = "api_access",
  REFRESH_TOKEN = "refresh_token",
  STUDIO_MEMBER_INVITATION = "studio_member_invitation",
}

export interface TokenAttributes {
  id: string;
  userId: string;
  token: string;
  type: TokenType;
  expiresAt: Date;
  metadata: string;
  usedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export type TokenCreationAttributes = Optional<
  TokenAttributes,
  "id" | "usedAt" | "metadata" | "createdAt" | "updatedAt"
>;

export class UserToken
  extends Model<TokenAttributes, TokenCreationAttributes>
  implements TokenAttributes
{
  declare id: string;
  declare userId: string;
  declare token: string;
  declare type: TokenType;
  declare expiresAt: Date;
  declare metadata: string;
  declare usedAt?: Date | null;
  declare createdAt?: Date;
  declare updatedAt?: Date;

  // Optional: Add helper methods
  isExpired(): boolean {
    if (!this.expiresAt) return false;
    return new Date() > this.expiresAt;
  }

  isUsed(): boolean {
    return this.usedAt !== null;
  }
}

export function defineUserToken(sequelize: Sequelize) {
  return UserToken.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      userId: {
        type: DataTypes.CHAR(36),
        allowNull: false,
        references: {
          model: "user",
          key: "id",
        },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },
      token: {
        type: DataTypes.STRING(255),
        allowNull: false,
        unique: true,
      },
      type: {
        type: DataTypes.ENUM(...Object.values(TokenType)),
        allowNull: false,
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
      },
      metadata: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      usedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "UserToken",
      tableName: "user_token",
      timestamps: true,
      indexes: [{ fields: ["userId"] }],
    }
  );
}
