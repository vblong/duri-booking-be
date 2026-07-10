import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
} from "../../helper/endpoint_helper.js";
import { getUsers } from "./user_service.js";
import { diManager } from "../../main.js";
import { DiToken, SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// Get all (Admin, manager)
router.post(
  "/users",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { filters } = req.body;
      const users = await getUsers(filters);
      return res.json(users);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

router.post("/me", authenticateToken, async (req, res) => {
  try {
    const userid = req.user.id;
    if (!userid) return endpointBadRequest(res, "Login required");
    const userService = diManager.get(SERVICE_TOKEN.USER);
    const updatedUser = await userService.updateUser(userid, req.body);
    return res.json(updatedUser);
  } catch (err) {
    return endpointError(res, err);
  }
});

// delete - anonymize user
router.delete(
  "/user/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const userService = diManager.get(DiToken.USER);
      const deletedUser = await userService.delete(id);
      return res.json(deletedUser);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);
