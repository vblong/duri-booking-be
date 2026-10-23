import express, { Request } from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
  endpointSuccess,
} from "../../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { SubscriptionUserService } from "../../subscription-user/subscription-user.service.js";
import {
  deleteRelationship,
  StudioEmployeeActor,
  StudioEmployeeService,
} from "./studio-employee.service.js";

type AuthenticatedRequest = Request & { user: StudioEmployeeActor };

export const studioEmployeeRoutes = express.Router();

const getStudioEmployeeService = (): StudioEmployeeService =>
  diManagerV2.get(DiToken.STUDIO_EMPLOYEE);

// get employees by studio
studioEmployeeRoutes.get("/studio-employee/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const employees = await getStudioEmployeeService().getByStudioId(id);
    return res.json(employees);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// assign employee
studioEmployeeRoutes.post(
  "/studio-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId, employeeId, alias, description } = req.body;
      const actor = (req as AuthenticatedRequest).user;

      const studioEmployeeService = getStudioEmployeeService();

      // Check privileges
      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManage) return endpointBadRequest(res, "Prohibited");

      // Check subscription (maxEmployees)
      const suService: SubscriptionUserService = diManagerV2.get(
        DiToken.SUBSCRIPTION_USER,
      );
      const isFull = await suService.isNumEmployeesMax(actor.id, studioId);
      if (isFull) throw new Error("Maximum members exceeded");

      const relationship = await studioEmployeeService.insertEmployee(
        employeeId,
        studioId,
        alias,
        description,
      );
      return res.json(relationship);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// assign employee (placeholder)
studioEmployeeRoutes.post(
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
      const actor = (req as AuthenticatedRequest).user;
      const studioEmployeeService = getStudioEmployeeService();

      // Check privileges
      const canManage = await studioEmployeeService.canManageStudio(
        actor.id,
        studioId,
      );
      if (!canManage) return endpointBadRequest(res, "Prohibited");

      // Check subscription (maxEmployees)
      const suService: SubscriptionUserService = diManagerV2.get(
        DiToken.SUBSCRIPTION_USER,
      );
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
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// change role
studioEmployeeRoutes.put(
  "/studio-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId } = req.body;
      const actor = (req as AuthenticatedRequest).user;
      const studioEmployeeService = getStudioEmployeeService();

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
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Remove employee from studio
studioEmployeeRoutes.post(
  "/studio-employee/remove",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId, employeeId } = req.body;
      const actor = (req as AuthenticatedRequest).user;

      const studioEmployeeService = getStudioEmployeeService();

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
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Remove relationship (Admin only)
studioEmployeeRoutes.delete(
  "/studio-employee/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;

      await deleteRelationship(id);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// accept invitation
studioEmployeeRoutes.post(
  "/studio-employee/invitation/accept",
  async (req, res) => {
    try {
      const { token, email, password, userId } = req.body;
      await getStudioEmployeeService().acceptInvitation(
        token,
        userId,
        email,
        password,
      );
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// decline invitation
studioEmployeeRoutes.post(
  "/studio-employee/invitation/decline",
  async (req, res) => {
    try {
      const { token, email, userId } = req.body;
      await getStudioEmployeeService().declineInvitation(token, userId, email);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// email existed
studioEmployeeRoutes.post(
  "/studio-employee/email/existed",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { email } = req.body;
      const result = await getStudioEmployeeService().emailExisted(email);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// get inivitation
studioEmployeeRoutes.post(
  "/studio-employee/invitation/get",
  async (req, res) => {
    try {
      const { token, userId, email } = req.body;
      const result = await getStudioEmployeeService().parseInvitation(
        token,
        userId,
        email,
      );
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// link email to an existing employee
studioEmployeeRoutes.post(
  "/studio-employee/link-email",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { relationshipId, email } = req.body;
      const actor = (req as AuthenticatedRequest).user;
      const result = await getStudioEmployeeService().linkEmail(
        relationshipId,
        email,
        actor,
      );
      return endpointBoolean(res, !!result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
