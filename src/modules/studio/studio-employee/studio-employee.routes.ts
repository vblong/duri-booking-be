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
import { authorizeStudioPermission } from "../../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../../studio-role/studio-permission.js";

type AuthenticatedRequest = Request & { user: StudioEmployeeActor };

export const studioEmployeeRoutes = express.Router();

const getStudioEmployeeService = (): StudioEmployeeService =>
  diManagerV2.get(DiToken.STUDIO_EMPLOYEE);

// PUBLIC get employees by studio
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
// TODO @deprecated frontend not use
studioEmployeeRoutes.post(
  "/studio/:studioId/studio-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_CREATE]),
  async (req, res) => {
    try {
      const { studioId, employeeId, alias, description } = req.body;
      const actor = (req as AuthenticatedRequest).user;

      const studioEmployeeService = getStudioEmployeeService();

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
  "/studio/:studioId/studio-employee/placeholder",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_CREATE]),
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

// Update
studioEmployeeRoutes.put(
  "/studio/:studioId/studio-employee",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_INFO_MANAGE]),
  async (req, res) => {
    try {
      const actor = (req as AuthenticatedRequest).user;
      const studioEmployeeService = getStudioEmployeeService();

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
  "/studio/:studioId/studio-employee/remove",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_DELETE]),
  async (req, res) => {
    try {
      const { studioId, employeeId } = req.body;
      const studioEmployeeService = getStudioEmployeeService();
      const relationship = await studioEmployeeService.removeEmployee(
        employeeId,
        studioId,
      );
      return res.json(relationship);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Remove relationship (SysAdmin only)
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

// PUBLIC accept invitation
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

// PUBLIC decline invitation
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
//  NO ACCEESS TO STUDIO RESOURCE , HENCE NO NEED STUDIO ROLE AUTHORIZATION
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

// PUBLIC get inivitation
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

// list pending (not yet accepted) invitations of a studio
studioEmployeeRoutes.get(
  "/studio/:studioId/studio-employee/invitations",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_CREATE]),
  async (req, res) => {
    try {
      const studioId = req.params.studioId as string;
      const result =
        await getStudioEmployeeService().getPendingInvitations(studioId);
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// link email to an existing employee
studioEmployeeRoutes.post(
  "/studio/:studioId/studio-employee/link-email",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.EMPLOYEE_CREATE]),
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
