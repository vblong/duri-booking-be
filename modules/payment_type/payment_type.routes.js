import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  PaymentMetadata,
  PaymentStudio,
  PaymentType,
} from "../../db/model_registry.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";

export const router = express.Router();

// Get all
router.get(
  "/payment-type",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const paymentTypes = await PaymentType.findAll();
      return res.json(paymentTypes);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// Get by id
router.get(
  "/payment-type/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const paymentType = await PaymentType.findByPk(id);
      return res.json(paymentType);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// create
router.post(
  "/payment-type",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const data = req.body;
      const paymentType = await PaymentType.create(data);
      return res.json(paymentType);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// update
router.put(
  "/payment-type/:paymentTypeId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { paymentTypeId } = req.params;

      const paymentType = await PaymentType.findByPk(paymentTypeId);
      if (!paymentType) return endpointBadRequest(res, "Not found");
      await paymentType.update(req.body);
      return res.json(paymentType);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// delete
router.delete(
  "/payment-type/:paymentTypeId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { paymentTypeId } = req.params;
      const paymentType = await PaymentType.findByPk(paymentTypeId);
      if (!paymentType) return endpointBadRequest(res, "Not found");
      let metadatas = await PaymentMetadata.findAll({
        where: {
          paymentTypeId: paymentTypeId,
        },
      });

      await Promise.all(metadatas.map((mt) => mt.destroy()));

      const paymentTypeStudio = await PaymentStudio.findAll({
        where: {
          paymentTypeId: paymentTypeId,
        },
      });
      await Promise.all(paymentTypeStudio.map((mts) => mts.destroy()));
      await paymentType.destroy();
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
