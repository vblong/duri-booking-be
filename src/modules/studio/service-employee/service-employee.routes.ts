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
import { ServiceEmployee } from "./service-employee.model.js";
import { ServiceEmployeeService } from "./service-employee.service.js";
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";

export const serviceEmployeeRoutes = express.Router();

// Get all
serviceEmployeeRoutes.get(
  "/service-employee",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const serviceEmployees = await ServiceEmployee.findAll();
      return res.json(serviceEmployees);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Get all by studioId
serviceEmployeeRoutes.get(
  "/studio/:studioId/service-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_READ]),
  async (req: any, res) => {
    try {
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const { studioId } = req.params;
      const serviceEmployees =
        await serviceEmployeeService.getByStudioId(studioId);
      return res.json(serviceEmployees);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Get by studioId and employeeId
serviceEmployeeRoutes.get(
  "/studio/:studioId/service-employee/employee/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_READ]),
  async (req: any, res) => {
    try {
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const { studioId, employeeId } = req.params;
      const result = await serviceEmployeeService.getByStudioEmployee(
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
serviceEmployeeRoutes.post(
  "/studio/:studioId/service-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const serviceEmployee = await serviceEmployeeService.create(req.body);
      return res.json(serviceEmployee);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Multi update
serviceEmployeeRoutes.post(
  "/studio/:studioId/service-employee/multi-update",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const input = {
        ...req.body,
      };
      const result = await serviceEmployeeService.multiUpdate(input);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Update
serviceEmployeeRoutes.put(
  "/studio/:studioId/service-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      const serviceEmployee = await serviceEmployeeService.update(req.body);
      return res.json(serviceEmployee);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Delete
serviceEmployeeRoutes.delete(
  "/studio/:studioId/service-employee/:serviceId/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_SERVICE_MANAGE]),
  async (req, res) => {
    try {
      const { serviceId, employeeId } = req.params;
      const service: ServiceEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EMPLOYEE,
      );
      await service.delete({ serviceId, employeeId });
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
