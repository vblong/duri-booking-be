import { Op, Transaction, UniqueConstraintError } from "sequelize";
import { User } from "../../../db/model_registry.js";
import { isStringError } from "../../../helper/endpoint_validator.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { Role } from "../role/role.model.js";
import {
  StudioEmployee,
} from "../studio/studio-employee/studio-employee.model.js";
import { Studio } from "../studio/studio_model.js";
import { StudioRolePermission } from "../studio-role/studio-role-permission.model.js";
import { StudioRole } from "../studio-role/studio-role.model.js";
import { supportRolePermissions } from "../studio-role/studio-permission.js";
import { UserRole } from "../user-role/user-role.model.js";
import {
  SUPPORT_ACCESS_DEFAULT_TTL_DAYS,
  SUPPORT_ACCESS_MAX_TTL_DAYS,
  SUPPORT_ROLE_NAME,
  SUPPORT_ROLE_SLUG,
} from "./support-access.constants.js";
import { StudioSupportAccess } from "./support-access.model.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface GrantSupportAccessInput {
  studioId: string;
  userId: string;
  actorId: string;
  expiresInDays?: number;
  expiresAt?: Date | string | null;
  note?: string | null;
}

/**
 * Manages temporary support access of a moderator account to a studio.
 *
 * The membership is a regular StudioEmployee row whose studioRoleId points to
 * the reserved "duri-support" studio role. The `studio_support_access` row is
 * the only place that knows the expiry; it is hard-deleted on revoke/expiry.
 */
export class SupportAccessService {
  async ensureSupportStudioRole(
    studioId: string,
    transaction?: Transaction,
  ): Promise<StudioRole> {
    const txOptions = transaction ? { transaction } : {};

    let role = await StudioRole.findOne({
      where: { studioId, slug: SUPPORT_ROLE_SLUG },
      ...txOptions,
    });

    if (!role) {
      try {
        role = await StudioRole.create(
          {
            studioId,
            name: SUPPORT_ROLE_NAME,
            slug: SUPPORT_ROLE_SLUG,
            description: "Temporary support access role",
            isDefault: false,
          },
          txOptions,
        );
      } catch (error) {
        // Concurrent grant created the role first.
        if (!(error instanceof UniqueConstraintError)) throw error;
        role = await StudioRole.findOne({
          where: { studioId, slug: SUPPORT_ROLE_SLUG },
          ...txOptions,
        });
      }
    }

    if (!role) throw new Error("Unable to create the support studio role");

    await this.syncSupportPermissions(role.id, transaction);
    return role;
  }

  private async syncSupportPermissions(
    studioRoleId: string,
    transaction?: Transaction,
  ) {
    const permissionKeys = [...new Set(supportRolePermissions())];
    const txOptions = transaction ? { transaction } : {};

    await StudioRolePermission.destroy({
      where: { studioRoleId },
      ...txOptions,
    });

    if (permissionKeys.length) {
      await StudioRolePermission.bulkCreate(
        permissionKeys.map((permissionKey) => ({
          studioRoleId,
          permissionKey,
          granted: true,
        })),
        txOptions,
      );
    }
  }

  async isModerator(userId: string): Promise<boolean> {
    const moderatorRole = await Role.findOne({
      where: { slug: "moderator" },
      attributes: ["id"],
      raw: true,
    });
    if (!moderatorRole) return false;

    const userRole = await UserRole.findOne({
      where: { userId, roleId: moderatorRole.id },
      attributes: ["userId"],
      raw: true,
    });

    return Boolean(userRole);
  }

  /**
   * True for pure support accounts. An account that is also admin or manager
   * is not considered "moderator only" (e.g. an internal admin helping out).
   */
  async isModeratorOnly(userId: string): Promise<boolean> {
    const roles = (await Role.findAll({
      where: { slug: { [Op.in]: ["moderator", "admin", "manager"] } },
      attributes: ["id", "slug"],
      raw: true,
    })) as { id: string; slug: string | null }[];

    if (!roles.length) return false;

    const assignments = (await UserRole.findAll({
      where: {
        userId,
        roleId: { [Op.in]: roles.map((role) => role.id) },
      },
      attributes: ["roleId"],
      raw: true,
    })) as { roleId: string }[];

    const assignedSlugs = new Set(
      assignments
        .map((a) => roles.find((role) => role.id === a.roleId)?.slug)
        .filter((slug): slug is string => Boolean(slug)),
    );

    return (
      assignedSlugs.has("moderator") &&
      !assignedSlugs.has("admin") &&
      !assignedSlugs.has("manager")
    );
  }

  /**
   * Clamps the requested TTL into [1 day, SUPPORT_ACCESS_MAX_TTL_DAYS].
   */
  private resolveExpiry(
    expiresInDays?: number,
    expiresAt?: Date | string | null,
  ): Date {
    const now = Date.now();
    const minExpiry = now + MS_PER_DAY;
    const maxExpiry = now + SUPPORT_ACCESS_MAX_TTL_DAYS * MS_PER_DAY;

    let requested: number;

    if (expiresAt !== undefined && expiresAt !== null) {
      const parsed = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
      if (Number.isNaN(parsed.getTime())) throw newError(ErrorEnum.BadRequest);
      requested = parsed.getTime();
    } else {
      const days = expiresInDays ?? SUPPORT_ACCESS_DEFAULT_TTL_DAYS;
      if (!Number.isFinite(days) || days <= 0) {
        throw newError(ErrorEnum.BadRequest);
      }
      requested = now + days * MS_PER_DAY;
    }

    return new Date(Math.min(Math.max(requested, minExpiry), maxExpiry));
  }

  async grant(input: GrantSupportAccessInput): Promise<StudioSupportAccess> {
    const { studioId, userId, actorId } = input;

    const error =
      isStringError(studioId, "studioId") ||
      isStringError(userId, "userId") ||
      isStringError(actorId, "actorId");
    if (error) throw error;

    const studio = await Studio.findByPk(studioId, { attributes: ["id", "createdBy"] });
    if (!studio) throw newError(ErrorEnum.NotFound);

    const user = await (User as any).findByPk(userId, { attributes: ["id"] });
    if (!user) throw newError(ErrorEnum.NotFound);

    if (studio.createdBy === userId) {
      throw new Error("Cannot grant support access to the studio owner");
    }
    if (!(await this.isModerator(userId))) {
      throw new Error("User does not have the moderator role");
    }

    const expiresAt = this.resolveExpiry(input.expiresInDays, input.expiresAt);

    return StudioSupportAccess.sequelize!.transaction(async (transaction) => {
      const supportRole = await this.ensureSupportStudioRole(
        studioId,
        transaction,
      );

      const existingAccess = await StudioSupportAccess.findOne({
        where: { studioId, userId },
        transaction,
      });

      const employee = await StudioEmployee.findOne({
        where: { studioId, employeeId: userId },
        transaction,
      });

      if (employee && !existingAccess) {
        throw new Error("User is already a member of this studio");
      }

      if (employee) {
        // Leftover support membership (or expired access not cleaned yet).
        employee.studioRoleId = supportRole.id;
        await employee.save({ transaction });
      } else {
        await StudioEmployee.create(
          {
            studioId,
            employeeId: userId,
            studioRoleId: supportRole.id,
            alias: SUPPORT_ROLE_NAME,
            description: "Temporary support access",
          },
          { transaction },
        );
      }

      if (existingAccess) {
        existingAccess.studioRoleId = supportRole.id;
        existingAccess.grantedBy = actorId;
        existingAccess.expiresAt = expiresAt;
        existingAccess.note = input.note ?? existingAccess.note ?? null;
        await existingAccess.save({ transaction });
        return existingAccess;
      }

      return StudioSupportAccess.create(
        {
          studioId,
          userId,
          studioRoleId: supportRole.id,
          grantedBy: actorId,
          expiresAt,
          note: input.note ?? null,
        },
        { transaction },
      );
    });
  }

  async listActive(studioId: string) {
    return StudioSupportAccess.findAll({
      where: {
        studioId,
        expiresAt: { [Op.gt]: new Date() },
      },
      include: [
        {
          model: User as any,
          as: "user",
          attributes: ["id", "name", "email"],
          required: false,
        },
        {
          model: User as any,
          as: "grantor",
          attributes: ["id", "name", "email"],
          required: false,
        },
        {
          model: StudioRole,
          attributes: ["id", "name", "slug"],
          required: false,
        },
      ],
      order: [["expiresAt", "ASC"]],
    });
  }

  async getActiveForUser(studioId: string, userId: string) {
    return StudioSupportAccess.findOne({
      where: {
        studioId,
        userId,
        expiresAt: { [Op.gt]: new Date() },
      },
    });
  }

  async getById(accessId: string) {
    return StudioSupportAccess.findByPk(accessId);
  }

  async listModeratorAccounts() {
    const moderatorRole = await Role.findOne({
      where: { slug: "moderator" },
      attributes: ["id"],
      raw: true,
    });
    if (!moderatorRole) return [];

    const userRoles = (await UserRole.findAll({
      where: { roleId: moderatorRole.id },
      attributes: ["userId"],
      raw: true,
    })) as { userId: string }[];

    if (!userRoles.length) return [];

    return (User as any).findAll({
      where: { id: { [Op.in]: userRoles.map((ur) => ur.userId) } },
      attributes: ["id", "name", "email"],
      order: [["name", "ASC"]],
    });
  }

  /**
   * Studio ids the user is currently a support account of.
   */
  async activeStudioIdsForUser(userId: string): Promise<string[]> {
    const rows = (await StudioSupportAccess.findAll({
      where: { userId, expiresAt: { [Op.gt]: new Date() } },
      attributes: ["studioId"],
      raw: true,
    })) as { studioId: string }[];

    return rows.map((row) => row.studioId);
  }

  /**
   * All support accesses of a user (active and not yet cleaned up by cron).
   * Used to hide expired studio memberships from the studio switcher.
   */
  async getAccessesByUser(userId: string) {
    return StudioSupportAccess.findAll({
      where: { userId },
      attributes: ["studioId", "studioRoleId", "expiresAt"],
      raw: true,
    });
  }

  /**
   * User ids with an active support access in the studio.
   */
  async activeUserIds(studioId: string): Promise<string[]> {
    const rows = (await StudioSupportAccess.findAll({
      where: {
        studioId,
        expiresAt: { [Op.gt]: new Date() },
      },
      attributes: ["userId"],
      raw: true,
    })) as { userId: string }[];

    return rows.map((row) => row.userId);
  }

  async revoke(accessId: string): Promise<boolean> {
    const access = await StudioSupportAccess.findByPk(accessId);
    if (!access) throw newError(ErrorEnum.NotFound);

    await StudioSupportAccess.sequelize!.transaction(async (transaction) => {
      await this.removeAccess(access, transaction);
    });

    return true;
  }

  async extend(accessId: string, expiresInDays: number): Promise<StudioSupportAccess> {
    if (!Number.isFinite(expiresInDays) || expiresInDays <= 0) {
      throw newError(ErrorEnum.BadRequest);
    }

    const access = await StudioSupportAccess.findByPk(accessId);
    if (!access) throw newError(ErrorEnum.NotFound);

    const now = Date.now();
    const base = Math.max(now, access.expiresAt.getTime());
    const maxExpiry = now + SUPPORT_ACCESS_MAX_TTL_DAYS * MS_PER_DAY;

    access.expiresAt = new Date(
      Math.min(base + expiresInDays * MS_PER_DAY, maxExpiry),
    );
    await access.save();

    return access;
  }

  /**
   * Deletes expired accesses and reconciles accesses whose StudioEmployee row
   * disappeared (e.g. removed manually by a studio manager).
   */
  async expireDueAccesses(now: Date = new Date()): Promise<number> {
    let removed = 0;

    const due = await StudioSupportAccess.findAll({
      where: { expiresAt: { [Op.lte]: now } },
    });

    for (const access of due) {
      await StudioSupportAccess.sequelize!.transaction(async (transaction) => {
        await this.removeAccess(access, transaction);
      });
      removed += 1;
    }

    const remaining = await StudioSupportAccess.findAll();
    if (!remaining.length) return removed;

    const employees = (await StudioEmployee.findAll({
      where: {
        studioId: { [Op.in]: [...new Set(remaining.map((a) => a.studioId))] },
        employeeId: { [Op.in]: [...new Set(remaining.map((a) => a.userId))] },
      },
      attributes: ["studioId", "employeeId"],
      raw: true,
    })) as { studioId: string; employeeId: string }[];

    const employeeKeys = new Set(
      employees.map((e) => `${e.studioId}:${e.employeeId}`),
    );

    for (const access of remaining) {
      if (employeeKeys.has(`${access.studioId}:${access.userId}`)) continue;
      await access.destroy();
      removed += 1;
    }

    return removed;
  }

  async revokeAllForUser(userId: string): Promise<number> {
    const accesses = await StudioSupportAccess.findAll({ where: { userId } });
    if (!accesses.length) return 0;

    await StudioSupportAccess.sequelize!.transaction(async (transaction) => {
      for (const access of accesses) {
        await this.removeAccess(access, transaction);
      }
    });

    return accesses.length;
  }

  /**
   * Drops the support state row after the membership was removed elsewhere
   * (e.g. a studio manager removed the support account from the team).
   */
  async dropAccessForMembership(
    studioId: string,
    userId: string,
  ): Promise<number> {
    return StudioSupportAccess.destroy({ where: { studioId, userId } });
  }

  async revokeAllForStudio(studioId: string): Promise<number> {    const accesses = await StudioSupportAccess.findAll({ where: { studioId } });
    if (!accesses.length) return 0;

    await StudioSupportAccess.sequelize!.transaction(async (transaction) => {
      for (const access of accesses) {
        await this.removeAccess(access, transaction);
      }
    });

    return accesses.length;
  }

  async assignModeratorRole(userId: string, actorId: string) {
    const moderatorRole = await Role.findOne({
      where: { slug: "moderator" },
      attributes: ["id"],
    });
    if (!moderatorRole) {
      throw new Error("Moderator role is not initialized");
    }

    const existing = await UserRole.findOne({
      where: { userId, roleId: moderatorRole.id },
    });
    if (existing) return existing;

    return UserRole.create({
      userId,
      roleId: moderatorRole.id,
      createdBy: actorId,
    });
  }

  /**
   * Removes the global moderator role and every support access of the account.
   */
  async removeModeratorRole(userId: string): Promise<boolean> {
    const moderatorRole = await Role.findOne({
      where: { slug: "moderator" },
      attributes: ["id"],
    });
    if (!moderatorRole) throw new Error("Moderator role is not initialized");

    await UserRole.destroy({
      where: { userId, roleId: moderatorRole.id },
    });

    await this.revokeAllForUser(userId);
    return true;
  }

  private async removeAccess(
    access: StudioSupportAccess,
    transaction: Transaction,
  ) {
    const employee = await StudioEmployee.findOne({
      where: {
        studioId: access.studioId,
        employeeId: access.userId,
      },
      transaction,
    });

    // Only remove the membership when it is still the support membership.
    // The account may have been turned into a regular employee in the meantime.
    if (employee && employee.studioRoleId === access.studioRoleId) {
      await employee.destroy({ transaction });
    }

    await access.destroy({ transaction });
  }
}
