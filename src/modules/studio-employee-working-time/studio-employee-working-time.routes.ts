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

export const studioEmployeeWorkingTimeRoutes = express.Router();

// Get ALL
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
    "/studio-employee-working-time",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            if (!actor) return endpointBadRequest(res, "Unauthorized");
            const { studioEmployeeId } = req.body;
            const studioEmployeeService = diManager.get(DiToken.STUDIO_EMPLOYEE);
            const studioEmployeeWorkingTimeService = diManagerV2.get(
                DiToken.StudioEmployeeWorkingTime,
            );
            const rela = (await studioEmployeeService.getById(studioEmployeeId)).get({
                plain: true,
            });
            if (!rela) return endpointBadRequest(res, "Can't find relationship");
            const studioId = rela.studioId;
            const canManage = await studioEmployeeService.canManageStudio(
                actor.id,
                studioId,
            );
            if (!canManage) return endpointBadRequest(res, "Can't manage studio");
            const workingTime = await studioEmployeeWorkingTimeService.create(
                req.body,
            );
            return res.json(workingTime);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// View working times of a specific relationship
studioEmployeeWorkingTimeRoutes.get(
    "/studio-employee-working-time/:studioEmployeeId",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res) => {
        try {
            const { studioEmployeeId } = req.params;
            const service = diManagerV2.get(DiToken.StudioEmployeeWorkingTime);
            const shifts = await service.getByStudioEmployeeId(studioEmployeeId);
            return res.json(shifts);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// Update
studioEmployeeWorkingTimeRoutes.put(
    "/studio-employee-working-time/:id",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req: any, res) => {
        try {
            const actor = req.user;
            const { id } = req.params;
            const service = diManagerV2.get(DiToken.StudioEmployeeWorkingTime);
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
    "/studio-employee-working-time/:id",
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    async (req, res) => {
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
