import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import { diManager, diManagerV2 } from "../../../main.js";
import {
    endpointBadRequest,
    endpointError,
    endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { StudioEmployeeWorkingTimeService } from "./studio-employee-working-time.service.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";
import { ErrorEnum } from "../errors/error.enum.js";

export const studioEmployeeWorkingTimeRoutes = express.Router();

// Get ALL (SYS ADMIN ONLY)
studioEmployeeWorkingTimeRoutes.get(
    "/studio-employee-working-time",
    authenticateToken,
    authorizeRoles(["admin"]),
    async (req, res) => {
        try {
            const service = diManagerV2.get(DiToken.StudioEmployeeWorkingTime);
            const workingTimes = await service.getAll();
            return res.json(workingTimes);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// CREATE
studioEmployeeWorkingTimeRoutes.post(
    "/studio/:studioId/studio-employee/working-time",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.EMPLOYEE_SHIFT_MANAGE]),
    async (req: any, res) => {
        try {
            const { studioEmployeeId } = req.body;
            const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
            const service: StudioEmployeeWorkingTimeService = diManagerV2.get(
                DiToken.StudioEmployeeWorkingTime,
            );
            const rela = (await studioEmployeeService.getById(studioEmployeeId)).get({
                plain: true,
            });
            if (!rela) return endpointBadRequest(res, ErrorEnum.NotFound);
            const workingTime = await service.create(req.body);
            return res.json(workingTime);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// View working times of a specific relationship
studioEmployeeWorkingTimeRoutes.get(
    "/studio/:studioId/studio-employee/working-time/:studioEmployeeId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.EMPLOYEE_SHIFT_READ]),
    async (req: any, res) => {
        try {
            const { studioEmployeeId } = req.params;
            const service: StudioEmployeeWorkingTimeService = diManagerV2.get(
                DiToken.StudioEmployeeWorkingTime,
            );
            const shifts = await service.getByStudioEmployeeId(studioEmployeeId);
            return res.json(shifts);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// Update
studioEmployeeWorkingTimeRoutes.put(
    "/studio/:studioId/studio-employee/working-time/:id",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.EMPLOYEE_SHIFT_MANAGE]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { id } = req.params;
            const service: StudioEmployeeWorkingTimeService = diManagerV2.get(
                DiToken.StudioEmployeeWorkingTime,
            );
            const updatedShift = await service.updateWorkingTime({
                ...req.body,
                id,
                actor,
            });
            return res.json(updatedShift);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// Delete
studioEmployeeWorkingTimeRoutes.delete(
    "/studio/:studioId/studio-employee/working-time/:id",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.EMPLOYEE_SHIFT_MANAGE]),
    async (req: any, res) => {
        try {
            const { id } = req.params;
            const service: StudioEmployeeWorkingTimeService = diManagerV2.get(
                DiToken.StudioEmployeeWorkingTime,
            );
            await service.deleteById(id);
            return endpointSuccess(res);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
