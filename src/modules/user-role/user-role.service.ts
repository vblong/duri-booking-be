import { isStringError } from "../../../helper/endpoint_validator.js";
import { Role } from "../role/role.model.js";
import { UserRole } from "./user-role.model.js";

export class UserRoleService {
  async create(userId: string, roleId: string, createdBy: string) {
    try {
      const error: Error | null =
        isStringError(userId, "userId") ||
        isStringError(roleId, "roleId") ||
        isStringError(createdBy, "createdBy");
      if (error) throw error;

      return await UserRole.create({
        roleId,
        userId,
        createdBy,
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async assignInitialRole(userId: string, createdBy: string) {
    try {
      const roles = await Role.findAll({ where: { default: true } });
      if (roles.length) {
        const initRole = roles[0];
        if (initRole) await this.create(userId, initRole.id, createdBy);
      }
      return;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByUserId(userId: string, details: boolean = false) {
    try {
      const error: Error | null = isStringError(userId, "userId");
      if (error) throw error;
      let userRoles = (await UserRole.findAll({ where: { userId } })).map((e) =>
        e.get({ plain: true })
      );
      if (details) {
        const roles = (await Role.findAll()).map((e) => e.get({ plain: true }));
        userRoles = userRoles.map((e) => ({
          ...e,
          detail: roles.find((r) => r.id === e.roleId),
        }));
      }
      return userRoles;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async assignByLevel(userId: string, level: number, createdBy: string) {
    try {
      const roles = await Role.findAll({
        where: {
          level,
        },
      });

      await Promise.all(
        roles.map(async (r) => {
          const roleAssigned = await UserRole.findOne({
            where: {
              roleId: r.id,
              userId: userId,
            },
          });
          if (roleAssigned) return null;
          return this.create(userId, r.id, createdBy);
        })
      );
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByRoleId(roleId: string) {
    try {
      const error: Error | null = isStringError(roleId, "roleId");
      if (error) throw error;
      return await UserRole.findAll({ where: { roleId } });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(userId: string, roleId: string) {
    try {
      const ur = await UserRole.findOne({
        where: {
          userId,
          roleId,
        },
      });
      if (!ur) throw new Error("User role not found");

      await ur.destroy();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
