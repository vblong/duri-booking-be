import {
  isPositiveNumberError,
  isStringError,
} from "../../../helper/endpoint_validator.js";
import { Role } from "./role.model.js";

export class RoleService {
  async create(
    name: string,
    slug: string,
    description: string,
    isSystem: boolean,
    level: number,
    createdBy: string
  ) {
    try {
      const error: Error | null =
        isStringError(name, "name") ||
        isStringError(createdBy, "createdBy") ||
        isPositiveNumberError(level, "level");
      if (error) throw error;

      return await Role.create({
        name,
        createdBy,
        description,
        isSystem,
        level,
        slug,
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async update(id: string, input: Partial<Role>) {
    try {
      const role: Role | null = await Role.findByPk(id);
      if (!role) throw new Error("Role not found");
      const allowUpdates = new Set([
        "name",
        "description",
        "isSystem",
        "level",
        "slug",
        "default",
      ]);
      for (const key of Object.keys(input)) {
        if (allowUpdates.has(key)) {
          // @ts-ignore
          role[key] = input[key];
        }
      }
      await role.save();
      return role;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async delete(id: string) {
    try {
      const role: Role | null = await Role.findByPk(id);
      if (!role) throw new Error("Role not found");
      if (role.isDefault()) throw new Error("Default role can't be deleted");
      await role.destroy();
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
