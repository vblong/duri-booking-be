import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { TokenType, UserToken } from "./user-token.model.js";
import { Op } from "sequelize";

export class UserTokenService {
  async create(
    userId: string,
    purpose: TokenType,
    ttlMs: number,
    metadata: string
  ) {
    try {
      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = await bcrypt.hash(token, 12);
      const expiresAt = new Date(Date.now() + ttlMs);

      await UserToken.create({
        userId,
        expiresAt,
        token: tokenHash,
        type: purpose,
        metadata: JSON.stringify(metadata),
      });
      return token;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async verify(userId: string, type: TokenType, token: string) {
    try {
      const userTokens = await UserToken.findAll({
        where: {
          userId,
          type,
          usedAt: null,
        },
      });
      for (const t of userTokens) {
        const result = await bcrypt.compare(
          token,
          t.get({ plain: true }).token
        );
        if (result) {
          t.usedAt = new Date();
          await t.save();
          return true;
        }
      }
      return false;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async cleanExpiredTokens() {
    try {
      await UserToken.destroy({
        where: {
          usedAt: {
            [Op.ne]: null,
          },
        },
      });
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
