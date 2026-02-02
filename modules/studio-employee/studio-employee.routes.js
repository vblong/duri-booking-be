import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import { deleteRelationship } from "./studio-employee.service.js";
import { diManager, diManagerV2 } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";
export const router = express.Router();

// get employees by studio
router.get("/studio-employee/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    const employees = await studioEmployeeService.getByStudioId(id);
    return res.json(employees);
  } catch (err) {
    return endpointError(res, err);
  }
});

// assign employee
router.post(
  "/studio-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId, employeeId, alias, description } = req.body;
      const actor = req.user;

      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );

      // Check privileges
      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManage) return endpointBadRequest(res, "Prohibited");

      // Check subscription (maxEmployees)
      const suService = diManagerV2.get(SERVICE_TOKEN.SUBSCRIPTION_USER);
      const isFull = await suService.isNumEmployeesMax(actor.id, studioId);
      if (isFull) throw new Error("Maximum members exceeded");

      const relationship = await studioEmployeeService.insertEmployee(
        employeeId,
        studioId,
        alias,
        description,
      );
      return res.json(relationship);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// assign employee (placeholder)
router.post(
  "/studio-employee/placeholder",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const {
        studioId,
        name,
        email,
        alias,
        description,
        assignAllWorkingTimes,
        assignAllServices,
      } = req.body;
      const actor = req.user;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );

      // Check privileges
      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManage) return endpointBadRequest(res, "Prohibited");

      // Check subscription (maxEmployees)
      const suService = diManagerV2.get(SERVICE_TOKEN.SUBSCRIPTION_USER);
      const isFull = await suService.isNumEmployeesMax(actor.id, studioId);
      if (isFull) throw new Error("Maximum members exceeded");

      const relationship =
        await studioEmployeeService.insertPlaceholderEmployee(
          actor,
          studioId,
          name ?? "Duri user",
          email ?? null,
          alias ?? "",
          description ?? "",
          assignAllWorkingTimes ?? true,
          assignAllServices ?? true,
        );
      return res.json(relationship);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// change role
router.put(
  "/studio-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId } = req.body;
      const actor = req.user;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );

      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );

      if (!canManage) return endpointBadRequest(res, "Prohibited");

      const result = await studioEmployeeService.updateRelationship({
        ...req.body,
        actorId: actor.id,
      });
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Remove employee from studio
router.post(
  "/studio-employee/remove",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId, employeeId } = req.body;
      const actor = req.user;

      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );

      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );

      if (!canManage) return endpointBadRequest(res, "Prohibited");

      const relationship = await studioEmployeeService.removeEmployee(
        employeeId,
        studioId,
        actor.id,
      );
      return res.json(relationship);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Remove relationship (Admin only)
router.delete(
  "/studio-employee/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;

      await deleteRelationship(id);
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// accept invitation
router.post("/studio-employee/invitation/accept", async (req, res) => {
  try {
    const { token, email, password, userId } = req.body;
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    await studioEmployeeService.acceptInvitation(
      token,
      userId,
      email,
      password,
    );
    return endpointSuccess(res);
  } catch (err) {
    return endpointError(res, err);
  }
});

// decline invitation
router.post("/studio-employee/invitation/decline", async (req, res) => {
  try {
    const { token, email, userId } = req.body;
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    await studioEmployeeService.declineInvitation(token, userId, email);
    return endpointSuccess(res);
  } catch (err) {
    return endpointError(res, err);
  }
});

// email existed
router.post(
  "/studio-employee/email/existed",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { email } = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const result = await studioEmployeeService.emailExisted(email);
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// get inivitation
router.post("/studio-employee/invitation/get", async (req, res) => {
  try {
    const { token, userId, email } = req.body;
    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
    const result = await studioEmployeeService.parseInvitation(
      token,
      userId,
      email,
    );
    return res.json(result);
  } catch (err) {
    return endpointError(res, err);
  }
});

// link email to an existing employee
router.post(
  "/studio-employee/link-email",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { relationshipId, email } = req.body;
      const actor = req.user;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const result = await studioEmployeeService.linkEmail(
        relationshipId,
        email,
        actor,
      );
      return endpointBoolean(res, !!result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);
