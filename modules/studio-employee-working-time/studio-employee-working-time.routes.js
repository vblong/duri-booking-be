import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import { diManager } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// Get ALL
router.get(
  "/studio-employee-working-time",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const service = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME);
      const workingTimes = await service.getAll();
      return res.json(workingTimes);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// CREATE
router.post(
  "/studio-employee-working-time",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const actor = req.user;
      if (!actor) return endpointBadRequest(res, "Unauthorized");
      const { studioEmployeeId } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const studioEmployeeWorkingTimeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME
      );
      const rela = (await studioEmployeeService.getById(studioEmployeeId)).get({
        plain: true,
      });
      if (!rela) return endpointBadRequest(res, "Can't find relationship");
      const studioId = rela.studioId;
      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId
      );
      if (!canManage) return endpointBadRequest(res, "Can't manage studio");
      const workingTime = await studioEmployeeWorkingTimeService.create(
        req.body
      );
      return res.json(workingTime);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// View working times of a specific relationship
router.get(
  "/studio-employee-working-time/:studioEmployeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const actor = req.user;
      const { studioEmployeeId } = req.params;
      const service = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME);
      const shifts = await service.getByStudioEmployeeId(
        studioEmployeeId,
        actor
      );
      return res.json(shifts);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Update
router.put(
  "/studio-employee-working-time/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const actor = req.user;
      const { id } = req.params;
      const service = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME);
      const updatedShift = await service.updateWorkingTime({
        ...req.body,
        id,
        actor,
      });
      return res.json(updatedShift);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Delete
router.delete(
  "/studio-employee-working-time/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const actor = req.user;
      const { id } = req.params;
      const service = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME);
      await service.deleteById(id, actor);
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
