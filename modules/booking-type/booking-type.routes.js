import express from "express";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../helper/endpoint_helper.js";
import { getBookingTypes } from "./booking-type.service.js";
import {
  authenticateToken,
  authorizeRoles,
} from "../../helper/authentication.js";
import { BookingType } from "../../db/model_registry.js";

export const router = express.Router();

// get all
router.get(
  "/booking-type/:studioId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { studioId } = req.params;
      const bookingTypes = await getBookingTypes(studioId);
      return res.json(bookingTypes);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// create
router.post(
  "/booking-type",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const data = req.body;
      const bookingType = await BookingType.create(data);
      return res.json(bookingType);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// update
router.put(
  "/booking-type/:bookingTypeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { bookingTypeId } = req.params;
      const bookingType = await BookingType.findByPk(bookingTypeId);
      if (!bookingType) return endpointBadRequest(res, "Not found");
      await bookingType.update(req.body);
      return res.json(bookingType);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

// delete
router.delete(
  "/booking-type/:bookingTypeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { bookingTypeId } = req.params;
      const bookingType = await BookingType.findByPk(bookingTypeId);
      await bookingType.destroy();
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
