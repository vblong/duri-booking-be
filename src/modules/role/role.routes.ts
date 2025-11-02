import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import { Role } from "./role.model.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { RoleService } from "./role.service.js";

export const router = express.Router();

router.get(
  "/role",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const roles = await Role.findAll();
      return res.json(roles);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

router.post(
  "/role",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req: any, res) => {
    try {
      const actorId = req?.user?.id;
      if (!actorId) return endpointBadRequest(req, "Error extracting actor");
      const { name, slug, description, isSystem, level } = req.body;
      const roleService: RoleService = diManagerV2.get<RoleService>(
        SERVICE_TOKEN.ROLE
      );
      const newRole = await roleService.create(
        name,
        slug,
        description,
        isSystem,
        level,
        req.user.id
      );
      return res.json(newRole);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

router.put(
  "/role/:roleId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { roleId } = req.params;
      const roleService: RoleService = diManagerV2.get(SERVICE_TOKEN.ROLE);
      const role = await roleService.update(roleId, req.body);
      return res.json(role);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);

router.delete(
  "/role/:roleId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { roleId } = req.params;
      const roleService: RoleService = diManagerV2.get(SERVICE_TOKEN.ROLE);
      await roleService.delete(roleId);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  }
);
