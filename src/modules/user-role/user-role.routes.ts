import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { UserRole } from "./user-role.model.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { UserRoleService } from "./user-role.service.js";

export const router = express.Router();

router.get(
  "/user-role",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const result = await UserRole.findAll();
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

router.get(
  "/user-role/:userId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const userRoleService: UserRoleService = diManagerV2.get(
        SERVICE_TOKEN.USER_ROLE
      );
      const result = await userRoleService.getByUserId(userId);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

router.post(
  "/user-role",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req: any, res) => {
    try {
      const { userId, roleId } = req.body;
      const actorId = req?.user?.id;
      if (!actorId) return endpointBadRequest(res, "Actor not found");
      const userRoleService: UserRoleService = diManagerV2.get(
        SERVICE_TOKEN.USER_ROLE
      );
      const ur = await userRoleService.create(userId, roleId, actorId);
      return res.json(ur);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

router.delete(
  "/user-role/:userId/:roleId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { userId, roleId } = req.params;
      const userRoleService: UserRoleService = diManagerV2.get(
        SERVICE_TOKEN.USER_ROLE
      );
      await userRoleService.delete(userId, roleId);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);
