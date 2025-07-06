import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import {
  deleteRelationship,
  getEmployees,
  insertEmployee,
} from "./studio-employee.service.js";
export const router = express.Router();

// get employees by studio
router.get("/studio-employee/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const employees = await getEmployees(id);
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
      const { studioId, employeeId } = req.body;
      const relationship = await insertEmployee(employeeId, studioId);
      return res.json(relationship);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// remove employee
router.delete(
  "/studio-employee/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;

      await deleteRelationship(id);
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
