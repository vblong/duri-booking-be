import jwt from "jsonwebtoken";
import { Role } from "../src/modules/role/role.model.js";
import { UserRole } from "../src/modules/user-role/user-role.model.js";
export const SECRET_KEY = "your_secret_key";

export const authenticateToken = (req, res, next) => {
  let token = req.headers["authorization"];
  if (!token) {
    return res.status(401).json({ message: "Access token required" });
  }

  // Check if token starts with 'Bearer ' and remove the prefix if it does
  if (token.startsWith("Bearer ")) {
    token = token.slice(7).trim(); // Remove the 'Bearer ' prefix
    const parts = token.split(" ");
    token = parts[0];
  }

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token", error: err });
    }
    req.user = user;
    next();
  });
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
