import express from "express";
import { endpointError } from "../../../helper/endpoint_helper.js";
import { UserToken } from "./user-token.model.js";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";

export const router = express.Router();

router.get(
  "/user-token",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const all = await UserToken.findAll();
      return res.json(all);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);
