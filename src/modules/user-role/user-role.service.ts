import { isStringError } from "../../../helper/endpoint_validator.js";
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

  async getByUserId(userId: string) {
    try {
      const error: Error | null = isStringError(userId, "userId");
      if (error) throw error;
      return await UserRole.findAll({ where: { userId } });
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
