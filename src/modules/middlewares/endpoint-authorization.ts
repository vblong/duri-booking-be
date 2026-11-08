import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { endpointBadRequest } from "../../../helper/endpoint_helper.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { StudioRoleService } from "../studio-role/studio-role.service.js";
import type { RequestHandler } from "express";

export const authorizeStudioPermission = (
    permissions: string[],
): RequestHandler => {
    if (permissions.length === 0) {
        throw new Error("At least one studio permission must be specified");
    }

    return async (req, res, next) => {
        const actorId = (req as typeof req & { user?: { id?: string } }).user?.id;
        const studioId = req.params.studioId;

        if (!actorId) {
            endpointBadRequest(res, ErrorEnum.Unauthenticated);
            return;
        }

        if (!studioId) {
            endpointBadRequest(res, ErrorEnum.BadRequest);
            return;
        }

        try {
            const service: StudioRoleService = diManagerV2.get(
                SERVICE_TOKEN.STUDIO_ROLE,
            );

            const { studioEmployeeId } = req.params;
            const permissionResults = await Promise.all(
                permissions.map((permission) =>
                    service.hasPermission(
                        actorId,
                        studioId,
                        permission,
                        studioEmployeeId,
                    ),
                ),
            );
            if (permissionResults.some((hasPermission) => !hasPermission)) {
                endpointBadRequest(res, ErrorEnum.Prohibited);
                return;
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};
