import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { StudioEmployee } from "../../../db/model_registry.js";
import { StudioRole } from "./studio-role.model.js";
import { StudioRoleService } from "./studio-role.service.js";
import { StudioPermission } from "./studio-permission.js";
import {
    endpointBadRequest,
    endpointError,
} from "../../../helper/endpoint_helper.js";
import { ErrorEnum } from "../errors/error.enum.js";

export const studioRoleRoutes = express.Router();

async function canManage(actorId: string, studioId: string) {
    const service: StudioRoleService = diManagerV2.get(SERVICE_TOKEN.STUDIO_ROLE);
    return service.hasPermission(actorId, studioId, "studio.manage");
}

// get available permission keys
studioRoleRoutes.get(
    "/studio/permissions/list",
    authenticateToken,
    (req, res) => {
        try {
            return res.json(Object.values(StudioPermission));
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// get all
studioRoleRoutes.get(
    "/studio/:studioId/roles",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res, next) => {
        try {
            if (!(await canManage((req as any).user.id, req.params.studioId))) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }

            const studioRoleService: StudioRoleService = diManagerV2.get(
                DiToken.STUDIO_ROLE,
            );
            const roles = studioRoleService.getByStudioId(req.params.studioId);
            return res.json(await roles);
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);

// create
studioRoleRoutes.post(
    "/studio/:studioId/roles",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res, next) => {
        try {
            if (!(await canManage((req as any).user.id, req.params.studioId))) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }
            const role = await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .createRole({
                    ...req.body,
                    studioId: req.params.studioId,
                });
            return res.status(201).json(role);
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);

// get a role by id
studioRoleRoutes.get(
    "/studio/:studioId/roles/:roleId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res, next) => {
        try {
            if (!(await canManage((req as any).user.id, req.params.studioId))) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }

            const role = await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .getById(req.params.roleId);

            if (!role) return endpointBadRequest(res, ErrorEnum.NotFound);

            return res.json(role);
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);

// update basic role information
studioRoleRoutes.put(
    "/studio/:studioId/role/:roleId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res, next) => {
        try {
            const role = await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .getById(req.params.roleId);

            if (role?.studioId !== req.params.studioId) {
                return endpointBadRequest(res, ErrorEnum.NotFound);
            }

            if (!(await canManage((req as any).user.id, role.studioId))) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }

            const updatedRole = await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .updateRole(req.params.roleId, {
                    name: req.body.name,
                    description: req.body.description,
                    isDefault: req.body.isDefault,
                });

            return res.json(updatedRole);
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);

// update permissions of a role
studioRoleRoutes.put(
    "/studio/:studioId/role/:roleId/permissions",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res, next) => {
        try {
            const role = await (StudioRole as any).findByPk(req.params.roleId);
            if (
                role?.studioId !== req.params.studioId ||
                !(await canManage((req as any).user.id, role.studioId))
            ) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }
            if (!Array.isArray(req.body.permissionKeys)) {
                return endpointBadRequest(res, ErrorEnum.BadRequest);
            }
            const permissions = await diManagerV2
                .get<StudioRoleService>(SERVICE_TOKEN.STUDIO_ROLE)
                .replacePermissions(req.params.roleId, req.body.permissionKeys);
            return res.json(permissions);
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);

// delete a role
studioRoleRoutes.delete(
    "/studio/:studioId/role/:roleId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res, next) => {
        try {
            const role = await (StudioRole as any).findByPk(req.params.roleId);
            if (role?.studioId !== req.params.studioId) {
                return endpointBadRequest(res, ErrorEnum.NotFound);
            }

            if (!(await canManage((req as any).user.id, req.params.studioId))) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }

            if (role.isSystem) {
                return endpointBadRequest(res, ErrorEnum.BadRequest);
            }

            await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .deleteRole(req.params.roleId);

            return res.status(204).send();
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);

// update roles of an employee
studioRoleRoutes.put(
    "/studio/:studioId/employee/:employeeId/role",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res, next) => {
        try {
            const { studioRoleId } = req.body;

            const role = await (StudioRole as any).findOne({
                where: { id: studioRoleId, studioId: req.params.studioId },
            });
            if (
                !role ||
                !(await canManage((req as any).user.id, req.params.studioId))
            ) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }

            const relationship = await (StudioEmployee as any).findOne({
                where: {
                    employeeId: req.params.employeeId,
                    studioId: req.params.studioId,
                },
            });
            if (!relationship)
                return res.status(404).json({ message: "Employee not found" });
            relationship.studioRoleId = studioRoleId;
            await relationship.save();
            return res.json(relationship);
        } catch (error: any) {
            return endpointError(res, error);
        }
    },
);
