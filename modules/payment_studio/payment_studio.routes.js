import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import { PaymentStudio } from "../../db/model_registry.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import { diManager, diManagerV2 } from "../../main.js";
import { DiToken, SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// Get all
router.get(
  "/payment-studio",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const paymentStudios = await PaymentStudio.findAll();
      return res.json(paymentStudios);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Get by studio id
router.get(
  "/payment-studio/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId } = req.params;
      const paymentStudio = await PaymentStudio.findAll({
        where: {
          studioId: studioId,
        },
      });
      if (!paymentStudio) return endpointBadRequest(res, "Not found");
      return res.json(paymentStudio);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Create
router.post(
  "/payment-studio",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const input = req.body;
      const paymentStudio = await PaymentStudio.create(input);
      return res.json(paymentStudio);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Update
router.put(
  "/payment-studio",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { paymentTypeId, studioId } = req.body;
      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
      const user = req.user;
      let canManage = await studioEmployeeService.canManageStudio(
        user.id,
        studioId,
      );
      if (user.role === "admin") canManage = true;
      if (!canManage) return endpointBadRequest(res, "Not permitted");

      const [paymentStudio] = await PaymentStudio.findAll({
        where: {
          paymentTypeId: paymentTypeId,
          studioId: studioId,
        },
      });

      if (!paymentStudio) return endpointBadRequest(res, "Not found");
      await paymentStudio.update(req.body);
      return res.json(paymentStudio);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

// Delete
router.delete(
  "/payment-studio/:studioId/:paymentTypeId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { paymentTypeId, studioId } = req.params;
      const [paymentStudio] = await PaymentStudio.findAll({
        where: {
          paymentTypeId: paymentTypeId,
          studioId: studioId,
        },
      });
      if (!paymentStudio) return endpointBadRequest(res, "Not found");
      await paymentStudio.destroy();
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);
