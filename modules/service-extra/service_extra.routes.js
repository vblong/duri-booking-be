import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
} from "../../helper/endpoint_helper.js";
import { ServiceExtra } from "../../db/model_registry.js";
import { v4 as uuidv4 } from "uuid";

export const router = express.Router();

// Get by service id
router.get(
  "/service-extra",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { serviceId } = req.query;
      const serviceExtras = await ServiceExtra.findAll({
        where: { serviceId },
      });
      return res.json(serviceExtras);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// get by id
router.get(
  "/service-extra/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtra = await ServiceExtra.findByPk(req.params.id);
      if (!serviceExtra) return endpointBadRequest(res, "Not found");
      return res.json(serviceExtra);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// create
router.post(
  "/service-extra",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      // Get the count of existing service extras for the specific serviceId
      const existingServiceExtras = await ServiceExtra.count({
        where: {
          serviceId: req.body.serviceId,
        },
      });
      const sortOrder = existingServiceExtras;

      const data = {
        ...req.body,
        id: uuidv4(), // Ensure ID is UUID
        sortOrder,
      };
      const serviceExtra = await ServiceExtra.create(data);
      res.status(201).json(serviceExtra);
    } catch (error) {
      console.error("Create ServiceExtra Error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// update
router.put(
  "/service-extra/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtra = await ServiceExtra.findByPk(req.params.id);
      if (!serviceExtra) {
        return endpointBadRequest(res, "Not found");
      }
      await serviceExtra.update(req.body);
      res.json(serviceExtra);
    } catch (error) {
      console.error("Update Error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// delete
router.delete(
  "/service-extra/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const serviceExtra = await ServiceExtra.findByPk(req.params.id);
      if (!serviceExtra) {
        return endpointBadRequest(res, "Not found");
      }
      await serviceExtra.destroy();
      return res.json({ message: "Deleted successfully" });
    } catch (error) {
      console.error("Delete Error:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);
