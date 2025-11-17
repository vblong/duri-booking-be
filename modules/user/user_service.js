import { Op } from "sequelize";
import { User } from "../../db/model_registry.js";
import { isNullError } from "../../helper/endpoint_validator.js";
import { BaseService } from "../core/base-service.js";

export class UserService extends BaseService {
  async updateUser(userId, input) {
    try {
      const model = this.getModel();
      const user = await model.findByPk(userId);
      if (!user) throw new Error("User not found");
      await user.update(input, {
        fields: ["name", "address", "phoneNumber", "description"],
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
}

export async function getUserById(id) {
  try {
    const user = await User.findByPk(id);
    if (!user) return Promise.reject(new Error("Can't find user"));
    return Promise.resolve(user);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isUserExisted(id) {
  try {
    const user = await getUserById(id);
    if (user) return Promise.resolve(true);
    Promise.resolve(false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getUsers(filters, pageIndex = 1, pageSize = 10) {
  try {
    const offset = (pageIndex - 1) * pageSize;
    const limit = pageSize;

    const error = isNullError(filters, "filters");
    if (error) return Promise.reject(new Error(error));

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
    return Promise.resolve({
      users: users,
      pageIndex: pageIndex,
      pageSize: pageSize,
    });
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
