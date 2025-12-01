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
import { diManager } from "../../main.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export const router = express.Router();

// get all
router.get("/booking-type/:studioId", async (req, res) => {
  try {
    const { studioId } = req.params;
    const bookingTypes = await getBookingTypes(studioId);
    return res.json(bookingTypes);
  } catch (err) {
    return endpointError(res, err);
  }
});

// create
router.post(
  "/booking-type",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const data = req.body;
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const canManage = await studioEmployeeService.canManageStudio(
        req.user.id,
        data.studioId
      );
      if (!canManage) return endpointBadRequest(res, "Can't manage studio");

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
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      if (bookingType.default) {
        const { flexibleTime, internal, multi_days } = req.body;
        if (flexibleTime || internal || multi_days) {
          return endpointBadRequest(
            res,
            "flexibleTime, internal or multi_days can't be modified from default booking type"
          );
        }
      }
      const canManage = await studioEmployeeService.canManageStudio(
        req.user.id,
        bookingType.studioId
      );
      if (!canManage) return endpointBadRequest(res, "Can't manage studio");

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
      if (!bookingType)
        return endpointBadRequest(res, "Booking type not found");
      if (bookingType.default)
        return endpointBadRequest(res, "Default booking type can't be deleted");
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const canManage = await studioEmployeeService.canManageStudio(
        req.user.id,
        bookingType.studioId
      );
      if (!canManage) return endpointBadRequest(res, "Can't manage studio");
      await bookingType.destroy();
      return endpointSuccess(res);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);
