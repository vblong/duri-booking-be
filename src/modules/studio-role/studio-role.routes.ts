import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { StudioRole } from "./studio-role.model.js";
import { StudioRoleService } from "./studio-role.service.js";
import { StudioPermission } from "./studio-permission.js";
import {
    endpointBadRequest,
    endpointError,
    endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioEmployee } from "../studio/studio-employee/studio-employee.model.js";
import { SUPPORT_ROLE_SLUG } from "../support-access/support-access.constants.js";

export const studioRoleRoutes = express.Router();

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

// get the current user's role in a studio
studioRoleRoutes.get(
    "/studio/:studioId/my-role",
    authenticateToken,
    async (req: any, res) => {
        try {
            const userId = req.user?.id;
            if (!userId) return endpointBadRequest(res, ErrorEnum.Unauthenticated);

            const role = await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .getUserRoleInStudio(userId, req.params.studioId);

            if (!role) return endpointBadRequest(res, ErrorEnum.NotFound);

            return res.json(role);
        } catch (error: any) {
            return endpointError(res, error);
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
            const studioRoleService: StudioRoleService = diManagerV2.get(
                DiToken.STUDIO_ROLE,
            );
            const roles = studioRoleService.getByStudioId(req.params.studioId!);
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
    authorizeStudioPermission([StudioPermission.EMPLOYEE_ROLE_PERMISSION_MANAGE]),
    async (req, res, next) => {
        try {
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
    authorizeStudioPermission([StudioPermission.EMPLOYEE_ROLE_PERMISSION_READ]),
    async (req, res, next) => {
        try {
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
    authorizeStudioPermission([StudioPermission.EMPLOYEE_ROLE_PERMISSION_MANAGE]),
    async (req, res, next) => {
        try {
            const role = await diManagerV2
                .get<StudioRoleService>(DiToken.STUDIO_ROLE)
                .getById(req.params.roleId);

            if (role?.studioId !== req.params.studioId) {
                return endpointBadRequest(res, ErrorEnum.NotFound);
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
    authorizeStudioPermission([StudioPermission.EMPLOYEE_ROLE_PERMISSION_MANAGE]),
    async (req, res, next) => {
        try {
            const role = await (StudioRole as any).findByPk(req.params.roleId);
            if (role?.studioId !== req.params.studioId) {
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
    authorizeStudioPermission([StudioPermission.EMPLOYEE_ROLE_PERMISSION_MANAGE]),
    async (req, res, next) => {
        try {
            const role = await (StudioRole as any).findByPk(req.params.roleId);
            if (role?.studioId !== req.params.studioId) {
                return endpointBadRequest(res, ErrorEnum.NotFound);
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
    authorizeStudioPermission([StudioPermission.EMPLOYEE_ROLE_MANAGE]),
    async (req: any, res, next) => {
        try {
            const { studioRoleId } = req.body;

            const role = await (StudioRole as any).findOne({
                where: { id: studioRoleId, studioId: req.params.studioId },
            });
            if (!role) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }
            // The support role is only bound through SupportAccessService.
            if (role.slug === SUPPORT_ROLE_SLUG) {
                return endpointBadRequest(res, ErrorEnum.Prohibited);
            }

            const relationship = await StudioEmployee.findOne({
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

// Migration purpose only
studioRoleRoutes.post(
    "/studio/role/migration",
    authenticateToken,
    authorizeRoles(["admin"]),
    async (req, res) => {
        try {
            const studioRolePermissionService: StudioRoleService = diManagerV2.get(
                DiToken.STUDIO_ROLE,
            );
            await studioRolePermissionService.resetAllStudiosRolesPermissions();
            return endpointSuccess(res);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
