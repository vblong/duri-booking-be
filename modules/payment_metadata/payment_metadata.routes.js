import express from "express";
import { PaymentMetadata } from "../../db/model_registry.js";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";

export const router = express.Router();

// Get all
router.get(
  "/payment-metadata",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const paymentMetadatas = await PaymentMetadata.findAll();
      return res.json(paymentMetadatas);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// get by id
router.get(
  "/payment-metadata/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const paymentMetadata = await PaymentMetadata.findByPk(id);
      return res.json(paymentMetadata);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// get by paymentTypeId
router.get(
  "/payment-metadata/payment-type/:paymentTypeId",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { paymentTypeId } = req.params;
      const paymentMetadata = await PaymentMetadata.findAll({
        where: {
          paymentTypeId: paymentTypeId,
        },
      });
      return res.json(paymentMetadata);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// create
router.post(
  "/payment-metadata",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const data = req.body;
      const paymentMetadata = await PaymentMetadata.create(data);
      return res.json(paymentMetadata);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// update
router.put(
  "/payment-metadata/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const paymentMetadata = await PaymentMetadata.findByPk(id);
      if (!paymentMetadata) return endpointBadRequest(res, "Not found");
      await paymentMetadata.update(req.body);
      return res.json(paymentMetadata);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// delete
router.delete(
  "/payment-metadata/:id",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const paymentMetadata = await PaymentMetadata.findByPk(id);
      if (!paymentMetadata) return endpointBadRequest(res, "Not found");
      await paymentMetadata.destroy();
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
