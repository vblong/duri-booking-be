import express from "express";
import {
  authenticateToken,
  authorizeRoles,
} from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";
import { BookingType } from "./booking-type.model.js";
import { BookingTypeService } from "./booking-type.service.js";

export const bookingTypeRoutes = express.Router();

// get all from studioId (public endpoint)
bookingTypeRoutes.get("/studio/:studioId/booking-type", async (req, res) => {
  try {
    const { studioId } = req.params;
    const bookingTypeService: BookingTypeService = diManagerV2.get(
      DiToken.BOOKING_TYPE,
    );
    const bookingTypes = await bookingTypeService.getByStudioId(studioId);
    return res.json(bookingTypes);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// get by id (public endpoint)
bookingTypeRoutes.get(
  "/studio/:studioId/booking-type/:id",
  async (req: any, res) => {
    try {
      const { studioId, id } = req.param;
      const bookingType = await BookingType.findOne({
        where: { id, studioId },
      });
      return res.json(bookingType);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// create
bookingTypeRoutes.post(
  "/studio/:studioId/booking-type",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req, res) => {
    try {
      const data = req.body;
      const bookingType = await BookingType.create(data);
      return res.json(bookingType);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// update
bookingTypeRoutes.put(
  "/studio/:studioId/booking-type/:bookingTypeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req, res) => {
    try {
      const { bookingTypeId } = req.params;
      const bookingType = await BookingType.findOne({
        where: { id: bookingTypeId, studioId: req.params.studioId },
      });
      if (!bookingType) return endpointBadRequest(res, ErrorEnum.NotFound);
      if (bookingType.default) {
        const { flexibleTime, internal, multi_days } = req.body;
        if (flexibleTime || internal || multi_days) {
          return endpointBadRequest(
            res,
            "flexibleTime, internal or multi_days can't be modified from default booking type",
          );
        }
      }

      await bookingType.update(req.body);
      return res.json(bookingType);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// delete
bookingTypeRoutes.delete(
  "/studio/:studioId/booking-type/:bookingTypeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.STUDIO_MANAGE]),
  async (req, res) => {
    try {
      const { bookingTypeId } = req.params;
      const bookingType = await BookingType.findOne({
        where: { id: bookingTypeId, studioId: req.params.studioId },
      });
      if (!bookingType) return endpointBadRequest(res, ErrorEnum.NotFound);
      if (bookingType.default)
        return endpointBadRequest(res, "Default booking type can't be deleted");
      await bookingType.destroy();
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);
