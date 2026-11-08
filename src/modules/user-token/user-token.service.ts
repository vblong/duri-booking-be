import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { TokenType, UserToken } from "./user-token.model.js";
import { Op } from "sequelize";

export class UserTokenService {
  async create(
    userId: string,
    purpose: TokenType,
    ttlMs: number,
    metadata: unknown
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

  async invalidateTokens(userId: string, type: TokenType) {
    try {
      const userTokens = await UserToken.findAll({
        where: {
          userId,
          type,
          [Op.or]: [
            { usedAt: { [Op.not]: null } },
            {
              [Op.and]: [
                { usedAt: null },
                {
                  expiresAt: {
                    [Op.lt]: new Date(),
                  },
                },
              ],
            },
          ],
        },
      });
      await Promise.all(userTokens.map((e) => e.destroy()));
    } catch (err: any) {
      throw new Error(err);
    }
    return true;
  }

  async verify(userId: string, type: TokenType, token: string) {
    try {
      const now = new Date();
      const userTokens = await UserToken.findAll({
        where: {
          userId,
          type,
          usedAt: null,
          expiresAt: { [Op.gt]: now },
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

  async findToken(userId: string, type: TokenType, token: string) {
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
        if (result) return t;
      }
      return null;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // Deletes tokens of the given type that expired more than `retentionDays` ago, including used ones
  async deleteTokensExpiredBefore(type: TokenType, retentionDays: number) {
    try {
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
      return await UserToken.destroy({
        where: {
          type,
          expiresAt: { [Op.lt]: cutoff },
        },
      });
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
