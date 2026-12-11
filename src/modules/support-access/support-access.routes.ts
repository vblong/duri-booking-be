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
import { User } from "../../../db/model_registry.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { ErrorEnum } from "../errors/error.enum.js";
import {
  GrantSupportAccessInput,
  SupportAccessService,
} from "./support-access.service.js";

export const supportAccessRoutes = express.Router();

const getService = (): SupportAccessService =>
  diManagerV2.get(DiToken.SUPPORT_ACCESS);

/**
 * Grant temporary support access to a moderator account.
 * Admin only: the actor is a support engineer, the target account is the
 * moderator account that will be placed in the studio for a limited time.
 */
supportAccessRoutes.post(
  "/studio/:studioId/support-access",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req: any, res) => {
    try {
      const studioId = req.params.studioId as string;
      const actorId = req.user?.id;
      if (!actorId) return endpointBadRequest(res, ErrorEnum.Unauthenticated);

      const { userId, email, expiresInDays, expiresAt, note } = req.body ?? {};

      let targetUserId = userId;
      if (!targetUserId && email) {
        const target = await (User as any).findOne({
          where: { email },
          attributes: ["id"],
          raw: true,
        });
        if (!target) return endpointBadRequest(res, ErrorEnum.NotFound);
        targetUserId = target.id;
      }
      if (!targetUserId) return endpointBadRequest(res, ErrorEnum.BadRequest);

      const input: GrantSupportAccessInput = {
        studioId,
        userId: targetUserId,
        actorId,
        ...(expiresInDays !== undefined && expiresInDays !== null
          ? { expiresInDays: Number(expiresInDays) }
          : {}),
        ...(expiresAt ? { expiresAt } : {}),
        ...(note !== undefined ? { note } : {}),
      };

      const access = await getService().grant(input);
      return res.status(201).json(access);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * List the active support accesses of a studio (admin only).
 */
supportAccessRoutes.get(
  "/studio/:studioId/support-access",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const accesses = await getService().listActive(
        req.params.studioId as string,
      );
      return res.json(accesses);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * Extend an access (capped at SUPPORT_ACCESS_MAX_TTL_DAYS from now).
 */
supportAccessRoutes.patch(
  "/studio/:studioId/support-access/:accessId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const studioId = req.params.studioId as string;
      const accessId = req.params.accessId as string;
      const expiresInDays = Number(req.body?.expiresInDays);

      const access = await getService().getById(accessId);
      if (!access || access.studioId !== studioId) {
        return endpointBadRequest(res, ErrorEnum.NotFound);
      }

      const updated = await getService().extend(accessId, expiresInDays);
      return res.json(updated);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * Revoke an access immediately (admin only).
 */
supportAccessRoutes.delete(
  "/studio/:studioId/support-access/:accessId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const studioId = req.params.studioId as string;
      const accessId = req.params.accessId as string;

      const access = await getService().getById(accessId);
      if (!access || access.studioId !== studioId) {
        return endpointBadRequest(res, ErrorEnum.NotFound);
      }

      await getService().revoke(accessId);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * The moderator account can check its own remaining support access.
 */
supportAccessRoutes.get(
  "/studio/:studioId/my-support-access",
  authenticateToken,
  async (req: any, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) return endpointBadRequest(res, ErrorEnum.Unauthenticated);

      const access = await getService().getActiveForUser(
        req.params.studioId as string,
        userId,
      );
      if (!access) return endpointBadRequest(res, ErrorEnum.NotFound);

      return res.json({
        id: access.id,
        studioId: access.studioId,
        expiresAt: access.expiresAt,
        note: access.note,
      });
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * List accounts holding the global moderator role (admin only).
 */
supportAccessRoutes.get(
  "/admin/moderator-accounts",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (_req, res) => {
    try {
      const accounts = await getService().listModeratorAccounts();
      return res.json(accounts);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * Grant the global moderator role to an account (admin only).
 */
supportAccessRoutes.post(
  "/admin/moderator-accounts",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req: any, res) => {
    try {
      const actorId = req.user?.id;
      if (!actorId) return endpointBadRequest(res, ErrorEnum.Unauthenticated);

      const { userId } = req.body ?? {};
      if (!userId) return endpointBadRequest(res, ErrorEnum.BadRequest);

      const user = await (User as any).findByPk(userId, {
        attributes: ["id"],
      });
      if (!user) return endpointBadRequest(res, ErrorEnum.NotFound);

      const userRole = await getService().assignModeratorRole(userId, actorId);
      return res.status(201).json(userRole);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/**
 * Remove the global moderator role and revoke all active support accesses.
 */
supportAccessRoutes.delete(
  "/admin/moderator-accounts/:userId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      await getService().removeModeratorRole(req.params.userId as string);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
