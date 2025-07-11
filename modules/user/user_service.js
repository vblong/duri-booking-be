import { User } from "../../db/model_registry.js";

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
