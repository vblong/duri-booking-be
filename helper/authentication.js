import { User } from "../db/model_registry.js";
import { Role } from "../src/modules/role/role.model.js";
import { UserRole } from "../src/modules/user-role/user-role.model.js";
import { verifyToken } from "./token.js";

export { SECRET_KEY, signToken, verifyToken } from "./token.js";

export const tryExtractUser = (req, res, next) => {
  let token = req.headers["authorization"];
  if (!token) {
    next();
    return;
  }

  // Check if token starts with 'Bearer ' and remove the prefix if it does
  if (token.startsWith("Bearer ")) {
    token = token.slice(7).trim(); // Remove the 'Bearer ' prefix
    const parts = token.split(" ");
    token = parts[0];
  }

  try {
    req.user = verifyToken(token);
  } catch {
    req.user = undefined;
  }
  next();
};

export const authenticateToken = async (req, res, next) => {
  let token = req.headers["authorization"];
  if (!token) {
    return res.status(401).json({ message: "Login required" });
  }
  // Check if token starts with 'Bearer ' and remove the prefix if it does
  if (token.startsWith("Bearer ")) {
    token = token.slice(7).trim(); // Remove the 'Bearer ' prefix
    const parts = token.split(" ");
    token = parts[0];
  }

  try {
    const payload = verifyToken(token);

    const user = await User?.findByPk(payload.id);
    if (!user) {
      return res.status(401).json({
        code: "ACCOUNT_NOT_FOUND",
      });
    }

    if (user.deleted_at) {
      return res.status(401).json({
        code: "ACCOUNT_DELETED",
      });
    }

    req.user = payload;
    req.dbUser = user;
    next();
  } catch {
    return res.status(401).json({
      code: "INVALID_TOKEN",
    });
  }
};

// Middleware to check for roles
export const authorizeRoles = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      const userRole = req.user?.role;
      const roles = (await Role.findAll()).map((e) => e.get({ plain: true }));
      const assignedRoles = (
        await UserRole.findAll({
          where: {
            userId: req.user?.id,
          },
        })
      ).map((e) => e.get({ plain: true }));
      const assignedRolesIds = new Set(assignedRoles.map((e) => e.roleId));
      const userRoles = roles
        .filter((e) => assignedRolesIds.has(e.id))
        .map((e) => e.name.toLowerCase());
      if (!userRole && userRoles.length === 0) {
        return res
          .status(403)
          .json({ message: "User role not found in the token" });
      }

      const foundRole =
        allowedRoles.includes(userRole) ||
        allowedRoles.some((r) => userRoles.includes(r));

      if (!foundRole) {
        return res
          .status(403)
          .json({ message: "Access denied: insufficient permissions" });
      }

      next(); // Role is valid, proceed to the next middleware/route handler
    } catch (err) {
      next(err);
    }
  };
};
