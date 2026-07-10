import { Op } from "sequelize";
import { User } from "../../db/model_registry.js";
import { isNullError } from "../../helper/endpoint_validator.js";
import { BaseService } from "../core/base-service.js";
import { normalizePhone } from "../../helper/phone_helper.js";
import { ErrorEnum, newError } from "../../src/modules/errors/error.enum.js";
import { UserRole } from "../../src/modules/user-role/user-role.model.js";
import { Role } from "../../src/modules/role/role.model.js";
import { Constants } from "../../consts.js";
import { SubscriptionUser } from "../../src/modules/subscription-user/subscription-user.model.js";

export class UserService extends BaseService {
  async updateUser(userId, input) {
    try {
      const model = this.getModel();
      const user = await model.findByPk(userId);
      if (!user) throw new Error("User not found");
      await user.update(input, {
        fields: ["name", "address", "phoneNumber", "description", "language"],
      });
      return user;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getUserById(id) {
    try {
      const model = this.getModel();
      const user = await model.findByPk(id);
      if (!user) throw new Error("Can't find user");
      return user.get({ plain: true });
    } catch (err) {
      throw new Error(err);
    }
  }

  async getUserWithPasswordById(id) {
    try {
      const model = this.getModel();
      const user = await model.scope("withPassword").findByPk(id);
      if (!user) throw new Error("Can't find user");
      return user.get({ plain: true });
    } catch (err) {
      throw new Error(err);
    }
  }

  async updatePassword(id, hashedPassword) {
    try {
      const model = this.getModel();
      const user = await model.scope("withPassword").findByPk(id);
      if (!user) throw new Error("Can't find user");
      user.password = hashedPassword;
      await user.save();
      return user.get({ plain: true });
    } catch (err) {
      throw new Error(err);
    }
  }

  async verifyEmail(id) {
    try {
      const model = this.getModel();
      const user = await model.findByPk(id);
      if (!user) throw new Error("Can't find user");
      if (user.emailVerified) throw new Error("Already verified");
      user.emailVerified = true;
      await user.save();
      return user.get({ plain: true });
    } catch (err) {
      throw new Error(err);
    }
  }

  // If phone number is existed, overwrite determine if we need to save a new one
  async updatePhoneNumber(userId, phoneNumber, overwrite) {
    try {
      const model = this.getModel();
      const user = await model.findByPk(userId);
      if (!user) throw new Error("Can't find user");
      if (user.phoneNumber && overwrite === false) return;
      const normalizedPhoneResult = normalizePhone(phoneNumber);
      if (normalizedPhoneResult) {
        user.phoneNumber = normalizedPhoneResult;
      } else user.phoneNumber = phoneNumber;
      await user.save();
      return user.get({ plain: true });
    } catch (err) {
      throw new Error(err);
    }
  }

  async delete(userId) {
    try {
      const model = this.getModel();
      const user = await model.findByPk(userId);
      if (!user) throw newError(ErrorEnum.NotFound);

      // Check for high level roles
      const uRoles = await UserRole.findAll({
        where: {
          userId,
        },
        raw: true,
      });
      const roleIds = uRoles.map((r) => r.roleId);
      const roles = await Role.findAll({
        where: {
          id: {
            [Op.in]: roleIds,
          },
        },
      });
      const containHighRoles = roles.some(
        (r) =>
          r.level === Constants.ROLE_ADMIN_LEVEL ||
          r.level === Constants.ROLE_MANAGER_LEVEL,
      );
      if (containHighRoles)
        throw new Error("Common.Error.AccountHasAdminOrManagerRole");

      // Check for existing subscriptions
      const uSubs = await SubscriptionUser.findAll({
        where: {
          userId,
          status: "active",
        },
        raw: true,
      });
      if (uSubs.length) throw new Error("Common.Error.AccountHasActivePlan");
      user.deleted_at = new Date();
      user.email = null;

      await user.save();
      return user.get({ plain: true });
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function getUserById(id) {
  try {
    const user = await User.findByPk(id, { raw: true });
    if (!user) throw new Error("Can't find user");
    return user;
  } catch (err) {
    throw new Error(err);
  }
}

export async function isUserExisted(id) {
  try {
    const user = await getUserById(id);
    return !!user;
  } catch (err) {
    throw new Error(err);
  }
}

export async function getUsers(filters, pageIndex = 1, pageSize = 10) {
  try {
    const offset = (pageIndex - 1) * pageSize;
    const limit = pageSize;

    const error = isNullError(filters, "filters");
    if (error) throw new Error(error);

    const { name } = filters;
    const users = await User.findAll({
      where: {
        [Op.or]: [
          {
            name: {
              [Op.like]: `%${name}%`,
            },
          },
          {
            email: {
              [Op.like]: `%${name}%`,
            },
          },
        ],
      },
      limit,
      offset,
    });
    return {
      users: users,
      pageIndex: pageIndex,
      pageSize: pageSize,
    };
  } catch (err) {
    throw new Error(err);
  }
}
