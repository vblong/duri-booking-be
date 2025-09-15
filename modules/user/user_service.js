import { Op, where } from "sequelize";
import { User } from "../../db/model_registry.js";
import { isNullError } from "../../helper/endpoint_validator.js";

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
