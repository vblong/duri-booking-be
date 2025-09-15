import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import { endpointError } from "../../helper/endpoint_helper.js";
import { getUsers } from "./user_service.js";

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
  }
);
