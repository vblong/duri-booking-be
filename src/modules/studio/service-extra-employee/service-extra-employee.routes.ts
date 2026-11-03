import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../../helper/authentication.js";
import {
  endpointError,
  endpointSuccess,
} from "../../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";
import { ServiceExtraEmployee } from "./service-extra-employee.model.js";
import { ServiceExtraEmployeeService } from "./service-extra-employee.service.js";

export const router = express.Router();

// SYSADMIN ONLYGet all
router.get(
  "/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const serviceExtraEmployees = await ServiceExtraEmployee.findAll();
      return res.json(serviceExtraEmployees);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Get all by studioId
router.get(
  "/studio/:studioId/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_READ]),
  async (req: any, res) => {
    try {
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const { studioId } = req.params;
      const serviceExtraEmployees =
        await serviceExtraEmployeeService.getByStudioId(studioId);
      return res.json(serviceExtraEmployees);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Get by studioId and employeeId
router.get(
  "/studio/:studioId/service-extra-employee/employee/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_READ]),
  async (req: any, res) => {
    try {
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const { studioId, employeeId } = req.params;
      const result = await serviceExtraEmployeeService.getByStudioEmployee(
        studioId,
        employeeId,
      );
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Create
router.post(
  "/studio/:studioId/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const serviceExtraEmployee = await serviceExtraEmployeeService.create(
        req.body,
      );
      return res.json(serviceExtraEmployee);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Multi update
router.post(
  "/studio/:studioId/service-extra-employee/multi-update",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req: any, res) => {
    try {
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const input = {
        ...req.body,
        actorId: req.user.id,
      };
      const result = await serviceExtraEmployeeService.multiUpdate(input);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Update
router.put(
  "/studio/:studioId/service-extra-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceExtraEmployeeService: ServiceExtraEmployeeService =
        diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
      const serviceExtraEmployee = await serviceExtraEmployeeService.update(
        req.body,
      );
      return res.json(serviceExtraEmployee);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Delete
router.delete(
  "/studio/:studioId/service-extra-employee/:serviceExtraId/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const { serviceExtraId, employeeId } = req.params;
      const service: ServiceExtraEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EXTRA_EMPLOYEE,
      );
      await service.delete({ serviceExtraId, employeeId });
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
