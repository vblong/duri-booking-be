import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import { ServiceExtraEmployee } from "../../db/model_registry.js";
import { diManager } from "../../main.js";
import {
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// Get all
router.get(
  "/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const serviceExtraEmployees = await ServiceExtraEmployee.findAll();
      return res.json(serviceExtraEmployees);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Get all by studioId
router.get(
  "/service-extra-employee/studio/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService = diManager.get(
        "serviceExtraEmployeeService"
      );
      const { studioId } = req.params;
      const serviceExtraEmployees =
        await serviceExtraEmployeeService.getByStudioId(studioId);
      return res.json(serviceExtraEmployees);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

router.get(
  "/service-extra-employee/studio/:studioId/employee/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE
      );
      const { studioId, employeeId } = req.params;
      const result = await serviceExtraEmployeeService.getByStudioEmployee(
        studioId,
        employeeId,
        req.user.id
      );
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Create
router.post(
  "/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService = diManager.get(
        "serviceExtraEmployeeService"
      );
      const serviceExtraEmployee = await serviceExtraEmployeeService.create(
        req.body
      );
      return res.json(serviceExtraEmployee);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Multi update
router.post(
  "/service-extra-employee/multi-update",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE
      );
      const input = {
        ...req.body,
        actorId: req.user.id,
      };
      const result = await serviceExtraEmployeeService.multiUpdate(input);
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Update
router.put(
  "/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService = diManager.get(
        "serviceExtraEmployeeService"
      );
      const serviceExtraEmployee = await serviceExtraEmployeeService.update(
        req.body
      );
      return res.json(serviceExtraEmployee);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Delete
router.delete(
  "/service-extra-employee/:serviceExtraId/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { serviceExtraId, employeeId } = req.params;
      const service = diManager.get("serviceExtraEmployeeService");
      await service.delete({ serviceExtraId, employeeId });
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
