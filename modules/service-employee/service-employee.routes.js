import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import { ServiceEmployee } from "../../db/model_registry.js";
import {
  endpointBoolean,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import { where } from "sequelize";
import { diManager } from "../../main.js";

export const router = express.Router();

// Get all
router.get(
  "/service-employee",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const serviceEmployees = await ServiceEmployee.findAll();
      return res.json(serviceEmployees);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Get all by studioId
router.get(
  "/service-employee/studio/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceEmployeeService = diManager.get("serviceEmployeeService");
      const { studioId } = req.params;
      const serviceEmployees = await serviceEmployeeService.getByStudioId(
        studioId
      );
      return res.json(serviceEmployees);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Create
router.post(
  "/service-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceEmployeeService = diManager.get("serviceEmployeeService");
      const serviceEmployee = await serviceEmployeeService.create(req.body);
      return res.json(serviceEmployee);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Update
router.put(
  "/service-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceEmployeeService = diManager.get("serviceEmployeeService");
      const serviceEmployee = await serviceEmployeeService.update(req.body);
      return res.json(serviceEmployee);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Delete
router.delete(
  "/service-employee/:serviceId/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { serviceId, employeeId } = req.params;
      const service = diManager.get("serviceEmployeeService");
      await service.delete({ serviceId, employeeId });
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
