import express from "express";
import { Op } from "sequelize";
import { pool } from "../../../db/db.js";
import { User } from "../../../db/model_registry.js";
import {
  authenticateToken,
  authorizeRoles,
  tryExtractUser,
} from "../../../helper/authentication.js";
import { convertTZ } from "../../../helper/date_helper.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
} from "../../../helper/endpoint_helper.js";
import {
  isArrayEmptyError,
  isStringError,
} from "../../../helper/endpoint_validator.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { BookingType } from "../booking-type/booking-type.model.js";
import { EventTypes } from "../events/event-types.js";
import { ServiceCatalog } from "../service/service-catalog/service_catalog_model.js";
import { ServiceExtra } from "../service/service-extra/service_extra_model.js";
import { ServiceGroup } from "../service/service-group/service_group_model.js";
import { Service } from "../service/service/service_model.js";
import { ServiceEmployeeAttributes } from "../studio/service-employee/service-employee.model.js";
import { ServiceEmployeeService } from "../studio/service-employee/service-employee.service.js";
import { ServiceExtraEmployeeAttributes } from "../studio/service-extra-employee/service-extra-employee.model.js";
import { ServiceExtraEmployeeService } from "../studio/service-extra-employee/service-extra-employee.service.js";
import { Studio } from "../studio/studio_model.js";
import { BookingService } from "./booking-service/booking_service_model.js";
import {
  bookingEditAdmin,
  BookingManagementService,
  cancelBooking,
  create,
  createBooking,
  getAvailableTimeslots,
  getMyBookings,
} from "./booking_service.js";
import {
  BookingV2Error,
  createBookingV2,
  getAvailableTimeslotsV2,
} from "./booking_v2.service.js";
import {
  bookingEditAdminV2,
  bookingNoteEditAdminV2,
  changeBookingEmployeeV2,
  rescheduleBookingV2,
} from "./booking_edit_v2.service.js";
import {
  createBookingByManagerV2,
  type ManagerBookingKind,
} from "./booking_create_v2.service.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StudioService } from "../studio/studio_service.js";
import { ServiceResourceService } from "../resource/service-resource/service-resource.service.js";
import { BookingTypeService } from "../booking-type/booking-type.service.js";
import { ServiceService } from "../service/service/service_service.js";
import { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import { EventBusService } from "../events/event-bus.service.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";

export const router = express.Router();

// For everyone to view their own bookings
router.get("/booking/my", authenticateToken, async (req: any, res) => {
  try {
    const { pageSize, pageIndex, sortBy, sortOder } = req.params;
    const bookings = await getMyBookings(
      req?.user?.id,
      pageSize ?? 10,
      pageIndex ?? 1,
      sortBy ?? "createdAt",
      sortOder ?? "DESC",
    );

    return res.json(bookings);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// PUBLIC Endpoint
// Answers a BookingV2Error with its own status (400 bad input, 409 concurrent change)
function endpointBookingError(res: any, err: any) {
  if (err instanceof BookingV2Error)
    return res.status(err.status).json({ message: err.message });
  return endpointError(res, err);
}

// Todo make bookingTime epoch instead of string
/** @deprecated Use POST /v2/booking-edit/:id. Depends on the host timezone and skips resource checks; to be removed. */
router.post("/booking-edit/:id", async (req: any, res) => {
  try {
    const { id } = req.params;
    const [bookings]: any = await pool.execute(
      `
      SELECT * FROM booking WHERE id = ?`,
      [id],
    );
    if (bookings?.length === 0)
      return endpointError(res, newError(ErrorEnum.NotFound));
    const { bookingTime, employeeId } = req.body;
    if (!bookingTime) {
      return endpointBadRequest(res, "bookingTime required");
    }

    const startTime = new Date(`${bookingTime}Z`);
    const endTime = new Date(startTime);
    endTime.setMinutes(
      startTime.getMinutes() + bookings?.[0]?.bookingDurationInMinutes,
    );

    const bookingEmployeeId = bookings[0]?.employeeId;
    if (!bookingEmployeeId)
      return endpointBadRequest(res, "Can't find team member");

    const bookingTypeService: BookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
    const studio = await bookingTypeService.getStudioByBookingType(
      bookings[0].bookingTypeId,
    );
    if(!studio) return endpointError(res, newError(ErrorEnum.NotFound));

    // Validate booking time input format
    const parts = bookingTime.split(" ");
    if (parts.length !== 2) return endpointBadRequest(res, "Bad booking time");
    const dateParts = parts[0].split("-");
    const timeParts = parts[1].split(":");
    if (dateParts.length !== 3 || timeParts.length !== 2)
      return endpointBadRequest(res, "Bad booking time");

    // Validate past time
    const now = new Date();
    const studioTime = convertTZ(now, studio.timezone);
    const studioProposeTime = new Date(studioTime);
    studioProposeTime.setDate(Number.parseInt(dateParts[2]));
    studioProposeTime.setMonth(Number.parseInt(dateParts[1]) - 1);
    studioProposeTime.setFullYear(Number.parseInt(dateParts[0]));
    studioProposeTime.setHours(
      Number.parseInt(timeParts[0]),
      Number.parseInt(timeParts[1]),
      0,
    );
    if (studioProposeTime < studioTime)
      return endpointBadRequest(res, "Time is in the past");

    // Validate outside business hours
    const studioEmployeeWorkingTimeService = diManagerV2.get(
      DiToken.StudioEmployeeWorkingTime,
    );
    const outsideWorkingHours =
      await studioEmployeeWorkingTimeService.isTimeOutsideShift(
        studio.id,
        employeeId,
        studioProposeTime,
      );
    if (outsideWorkingHours)
      return endpointBadRequest(res, "Outside business hours");

    const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
    const employeeBelongsToStudio =
      await studioEmployeeService.isEmployeeInStudio(employeeId, studio.id);
    if (!employeeBelongsToStudio)
      return endpointError(res, new Error("Team member not found"));

    // Application booking types
    const bookingTypes = (
      await BookingType.findAll({ where: { studioId: studio.id } })
    ).map((e) => e.get({ plain: true }));
    const bookingTypeIds = bookingTypes.map((e) => e.id);
    const placeholderIds = bookingTypeIds.map(() => "?").join(",");

    // Check for conflicts
    let [existingBookings]: any = await pool.execute(
      `SELECT bookingTime, bookingDurationInMinutes FROM booking SQL_NO_CACHE WHERE DATE(bookingTime) = ? AND id != ? and status = 'open' AND employeeId = ? AND bookingTypeId IN(${placeholderIds})`,
      [
        startTime.toISOString().split("T")[0],
        id,
        employeeId,
        ...bookingTypeIds,
      ],
    );

    const conflict = existingBookings.some((booking: any) => {
      const bookingStart = new Date(`${booking.bookingTime}Z`);
      const bookingEnd = new Date(bookingStart);
      bookingEnd.setUTCMinutes(
        bookingEnd.getUTCMinutes() + booking.bookingDurationInMinutes,
      );
      return !(
        endTime.getTime() <= bookingStart.getTime() ||
        startTime.getTime() >= bookingEnd.getTime()
      );
    });
    if (conflict)
      return endpointError(res, new Error("Time slot not available"));

    const bookingService = await BookingService.findAll({
      where: { bookingId: bookings?.[0].id },
      raw: true,
    });

    const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
    const seService: ServiceExtraService = diManagerV2.get(DiToken.SERVICE_EXTRA);
    const serviceIds = bookingService.map((e) => e.serviceId);
    const servicesData = await sService.getTotalPriceAndDurationByEmployeeId(
      serviceIds,
      employeeId,
    );
    const serviceExtrasData =
      await seService.getTotalPriceAndDurationByEmployeeId(
        serviceIds,
        employeeId,
      );
    const totalPrice = servicesData.totalPrice + serviceExtrasData.totalPrice;
    const totalDuration =
      servicesData.totalDuration + serviceExtrasData.totalDuration;
    const [employees]: any = await pool.execute(
      `SELECT * FROM user WHERE id = ?`,
      [employeeId],
    );
    const booking = {
      ...bookings[0],
      totalPrice,
      bookingTotalPrice: totalPrice,
      bookingDurationInMinutes: totalDuration,
      employee: employees?.[0] ?? {},
      studio: studio.get({ plain: true }),
      version: (bookings[0]?.version ?? 0) + 1,
    };
    const newStartTime = new Date(`${bookingTime}Z`);
    const newEndTime = new Date(newStartTime);
    newEndTime.setUTCMinutes(
      newEndTime.getUTCMinutes() + booking.bookingDurationInMinutes,
    );

    // Actual update to DB
    await pool.execute(
      "UPDATE booking SET bookingTime = ?, bookingEndTime = ?, version = ?, employeeId = ?, bookingTotalPrice = ?, bookingDurationInMinutes = ? WHERE id = ?",
      [
        bookingTime,
        newEndTime.toISOString().slice(0, 19).replace("T", " "),
        (booking?.version ?? 0) + 1,
        employeeId,
        booking.bookingTotalPrice,
        booking.bookingDurationInMinutes,
        id,
      ],
    );

    // TODO Test and use sequelize model instead of raw query
    // await Booking.update(
    //   {
    //     bookingTime,
    //     bookingEndTime: newEndTime.toISOString().slice(0, 19).replace("T", " "),
    //     version: (booking[0]?.version ?? 0) + 1,
    //   },
    //   {
    //     where: { id: id },
    //   }
    // );

    // Send emails
    const eventBusService: EventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
    eventBusService.emit(EventTypes.Booking.Rescheduled, {
      booking,
      oldTimeStr: booking.bookingTime,
      newTimeStr: bookingTime,
      oldEmployeeId: bookingEmployeeId,
      newEmployeeId: employeeId,
    });
    return res.status(200).json({ message: "success", booking: id });
  } catch (err: any) {
    console.log("Edit booking failed", err);
    return endpointError(res, err);
  }
});

// PUBLIC Endpoint
// Customer reschedule. Same request/response contract as /booking-edit/:id, but with
// the full set of booking rules (see rescheduleBookingV2).
router.post("/v2/booking-edit/:id", async (req: any, res) => {
  try {
    const { id } = req.params;
    const { bookingTime, employeeId } = req.body;
    await rescheduleBookingV2(id, { bookingTime, employeeId });
    return res.status(200).json({ message: "success", booking: id });
  } catch (err: any) {
    console.log("Edit booking failed", err);
    return endpointBookingError(res, err);
  }
});

// PUBLIC Endpoint
/** @deprecated Use POST /v2/available-timeslots. Depends on the host timezone; to be removed. */
router.post("/available-timeslots", async (req: any, res) => {
  try {
    /** INPUT VALIDATION */
    const { serviceIds, date, studioId, excludeBookingIds, employeeIds } =
      req.body;
    const error =
      isArrayEmptyError(employeeIds, "employeeIds") ||
      isArrayEmptyError(serviceIds, "serviceIds") ||
      isStringError(date, "date") ||
      isStringError(studioId, "studioId");
    if (error) return endpointError(res, error);

    const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
    const validStudio = await studioService.studioValid(studioId);
    if (!validStudio) return res.json([]);

    // Validate services & serviceExtras:
    // - not internal
    // - must be existed
    const services = await Service.findAll({
      where: { id: { [Op.in]: serviceIds } },
      raw: true,
    });
    const serviceExtras = await ServiceExtra.findAll({
      where: { id: { [Op.in]: serviceIds } },
      raw: true,
    });
    if (services.length + serviceExtras.length === 0) {
      return res.status(400).json({ error: "No valid services/extras found" });
    }

    // Get all required resources from the provided serviceIds
    const serviceResourceService = diManagerV2.get(DiToken.SERVICE_RESOURCE);
    const requiredResources: ServiceResourceService =
      await serviceResourceService.getRequiredResourceByServiceIds(serviceIds);

    const studio = await Studio.findByPk(studioId);
    if (!studio) return endpointError(res, newError(ErrorEnum.NotFound));
    /** END INPUT VALIDATION */

    // Validate if they are assigned to the employee
    const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
      DiToken.SERVICE_EMPLOYEE,
    );
    const serviceExtraEmployeeService: ServiceExtraEmployeeService =
      diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
    const results = [];
    for (const employeeId of employeeIds) {
      const se = await serviceEmployeeService.getByServicesEmployees(
        serviceIds,
        [employeeId],
      );
      const see = await serviceExtraEmployeeService.getByServiceExtrasEmployees(
        serviceIds,
        [employeeId],
      );
      // Not all searching service ids are provided by the employee
      if (se.length + see.length !== serviceIds.length) {
        results.push({
          employeeId: employeeId,
          availableSlots: [],
          numOfBookings: 0,
        });
        continue;
      }
      const seMap: any = {};
      const seeMap: any = {};
      for (const e of se) seMap[e.serviceId] = e;
      for (const e of see) seeMap[e.serviceExtraId] = e;

      const totalDuration =
        services.reduce(
          (sum, service) =>
            sum +
            (seMap[service.id]?.durationInMinutes ?? service.durationInMinutes),
          0,
        ) +
        serviceExtras.reduce(
          (sum, s) =>
            sum + (seeMap[s.id]?.durationInMinutes ?? s.durationInMinutes),
          0,
        );
      const { slots, existingBookings } = await getAvailableTimeslots(
        excludeBookingIds,
        date,
        totalDuration,
        studioId,
        employeeId,
        requiredResources,
      );

      results.push({
        employeeId: employeeId,
        availableSlots: slots,
        numOfBookings: existingBookings,
      });
    }
    return res.json(results);
  } catch (error: any) {
    return endpointError(res, error);
  }
});

// PUBLIC Endpoint
// Same request/response contract as /available-timeslots. Slot strings are
// "YYYY-MM-DDTHH:mm:00.000Z" holding the studio's wall-clock time.
router.post("/v2/available-timeslots", async (req: any, res) => {
  try {
    const { serviceIds, date, studioId, excludeBookingIds, employeeIds } =
      req.body;
    const results = await getAvailableTimeslotsV2({
      serviceIds,
      date,
      studioId,
      excludeBookingIds,
      employeeIds,
    });
    return res.json(results);
  } catch (error: any) {
    if (error?.message === ErrorEnum.BadRequest)
      return endpointBadRequest(res, "No valid services/extras found");
    return endpointError(res, error);
  }
});

// PUBLIC Endpoint
/** @deprecated Use POST /v2/make-booking. Depends on the host timezone; to be removed. */
router.post("/make-booking", tryExtractUser, async (req: any, res) => {
  try {
    let input = { ...req.body };
    if (req.user) {
      input = {
        ...input,
        createdBy: req?.user?.id,
      };
    }
    const result = await createBooking(input);
    return res.json(result);
  } catch (error: any) {
    return endpointError(res, error);
  }
});

// PUBLIC Endpoint
// Same request/response contract as /make-booking. bookingTime is the studio's
// wall-clock time, format "YYYY-MM-DD HH:mm".
router.post("/v2/make-booking", tryExtractUser, async (req: any, res) => {
  try {
    let input = { ...req.body };
    if (req.user) {
      input = {
        ...input,
        createdBy: req?.user?.id,
      };
    }
    const result = await createBookingV2(input);
    return res.json(result);
  } catch (error: any) {
    return endpointBookingError(res, error);
  }
});

// PUBLIC Endpoint
router.post("/getBookingById", async (req: any, res: any) => {
  try {
    const { bookingId } = req.body;
    if (!bookingId) return endpointBadRequest(res);

    let [bookings]: any = await pool.execute(
      `SELECT * FROM booking WHERE id = ?`,
      [bookingId],
    );

    if (bookings?.length === 0) {
      return res.status(400).json({ error: "No booking found" });
    }
    bookings = bookings.map((b: any) => {
      let startTime = b?.bookingTime;
      let endTime = b?.bookingEndTime;
      if (startTime.split(" ")?.length === 1)
        startTime = `${startTime} 00:00:00`;
      if (endTime.split(" ")?.length === 1) endTime = `${endTime} 00:00:00`;
      return {
        ...b,
        bookingTime: startTime,
        bookingEndTime: endTime,
      };
    });
    let mapBookingServices: BookingService[] = [];
    let allServiceCatalogs: ServiceCatalog[] = [];
    let allServiceGroups: ServiceGroup[] = [];
    let allServices: Service[] = [];
    let allServiceExtras: ServiceExtra[] = [];
    let employee: any = null;
    let studioEmployee: any = null;
    mapBookingServices = await BookingService.findAll({
      where: { bookingId },
      raw: true,
    });
    if (mapBookingServices?.length) {
      allServices = await Service.findAll({
        where: { id: mapBookingServices.map((e) => e.serviceId) },
        raw: true,
      });
      allServiceExtras = await ServiceExtra.findAll({
        where: { id: mapBookingServices.map((e) => e.serviceId) },
        raw: true,
      });
      if (allServices.length) {
        allServiceGroups = await ServiceGroup.findAll({
          where: { id: allServices.map((service) => service.serviceGroupId) },
          raw: true,
        });
      }
      if (allServiceGroups.length) {
        allServiceCatalogs = await ServiceCatalog.findAll({
          where: {
            id: allServiceGroups.map((sg) => sg.serviceCatalogId),
          },
          raw: true,
        });
      }
    }

    let studio: Studio | null = null;
    if (bookings.length) {
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const bookingTypeService: BookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);

      const booking = bookings[0];
      employee = await userService.getUserById(booking.employeeId);
      studio = await bookingTypeService.getStudioByBookingType(
        booking?.bookingTypeId,
      );
      if(!studio) return endpointError(res, newError(ErrorEnum.NotFound));
      studioEmployee = await studioEmployeeService.getByStudioEmployee(
        studio.id,
        employee.id,
      );
    }

    // se & see
    const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
      DiToken.SERVICE_EMPLOYEE,
    );
    const serviceExtraEmployeeService: ServiceExtraEmployeeService =
      diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
    const serviceIds = mapBookingServices.map((e) => e.serviceId);
    const se: ServiceEmployeeAttributes[] =
      await serviceEmployeeService.getByServicesEmployees(serviceIds, [
        employee.id,
      ]);
    const see: ServiceExtraEmployeeAttributes[] =
      await serviceExtraEmployeeService.getByServiceExtrasEmployees(
        serviceIds,
        [employee.id],
      );
    const seMap: { [key: string]: ServiceEmployeeAttributes } = {};
    const seeMap: { [key: string]: ServiceExtraEmployeeAttributes } = {};
    for (const s of se) seMap[s.serviceId] = s;
    for (const se of see) seeMap[se.serviceExtraId] = se;

    bookings = bookings.map((booking: any) => {
      const serviceIdsOfBooking = new Set(
        mapBookingServices
          .filter((mbs) => mbs.bookingId === booking.id)
          .map((siob) => siob.serviceId),
      );

      const servicesOfBooking = allServices
        .filter((service) => serviceIdsOfBooking.has(service.id))
        .map((service) => ({
          ...service,
          price: seMap[service.id]?.price ?? service.price,
          durationInMinutes:
            seMap[service.id]?.durationInMinutes ?? service.durationInMinutes,
        }));

      const serviceExtrasOfBooking = allServiceExtras
        .filter((serviceExtra) => serviceIdsOfBooking.has(serviceExtra.id))
        .map((see) => ({
          ...see,
          price: seeMap[see.id]?.price ?? see.price,
          durationInMinutes:
            seeMap[see.id]?.durationInMinutes ?? see.durationInMinutes,
        }));
      const serviceGroupIdsOfBooking = new Set(
        servicesOfBooking.map((sob) => sob.serviceGroupId),
      );
      const serviceGroupsOfBooking = allServiceGroups.filter((sg) =>
        serviceGroupIdsOfBooking.has(sg.id),
      );
      const serviceCatalogIdsOfBooking = new Set(
        serviceGroupsOfBooking.map((sg) => sg.serviceCatalogId),
      );
      let serviceCatalogsOfBooking = allServiceCatalogs.filter((sc) =>
        serviceCatalogIdsOfBooking.has(sc.id),
      );
      // reconstructing
      const serviceCatalogsOfBookingDTO = serviceCatalogsOfBooking.map((sc) => {
        const filteredServiceGroups = serviceGroupsOfBooking
          .filter((sg) => sg.serviceCatalogId === sc.id)
          .map((sg) => {
            const filteredServices = servicesOfBooking
              .filter((s) => s.serviceGroupId === sg.id)
              .map((s) => {
                const filteredServiceExtras = serviceExtrasOfBooking.filter(
                  (se) => se.serviceId === s.id,
                );
                return {
                  ...s,
                  serviceExtras: filteredServiceExtras,
                };
              });
            return {
              ...sg,
              services: filteredServices,
            };
          });
        return {
          ...sc,
          serviceGroups: filteredServiceGroups,
        };
      });

      return {
        ...booking,
        serviceCatalogs: serviceCatalogsOfBookingDTO,
        employee: {
          ...employee,
          relationship: studioEmployee,
        },
        studio,
      };
    });
    return res.status(200).json(bookings);
  } catch (error: any) {
    return endpointError(res, error);
  }
});

// PUBLIC Endpoint
router.delete("/booking-cancle/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { sendNotification } = req.query;
    const updatedBooking = await cancelBooking(id, sendNotification === "true");
    return res.json(updatedBooking);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// Create booking
/** @deprecated Use POST /v2/studio/:studioId/booking. Takes the studio from the body's booking type and finds customers across all studios; to be removed. */
router.post(
  "/studio/:studioId/booking",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_CREATE]),
  async (req: any, res) => {
    try {
      const input = { ...req.body, createdBy: req?.user?.id };
      const result = await create(input);
      return endpointBoolean(res, result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

//  Create non-customer binding booking (e.g block, vacation)
/** @deprecated Use POST /v2/studio/:studioId/booking/other. Same implementation as the one above; to be removed. */
router.post(
  "/studio/:studioId/booking/other",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_CREATE_OTHER]),
  async (req: any, res) => {
    try {
      const input = { ...req.body, createdBy: req?.user?.id };
      const result = await create(input);
      return endpointBoolean(res, result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Same body as the old create: bookingTypeId, bookingTime, employeeId and, depending on
// the type, serviceIds or bookingEndTime, plus optional customerId, name, email, phone,
// notes, language, sendEmail. Responds { message: "success", booking: <id> }.
const managerCreateHandler = (kind: ManagerBookingKind) => async (req: any, res: any) => {
  try {
    const b = req.body ?? {};
    const booking = await createBookingByManagerV2({
      studioId: req.params.studioId,
      kind,
      bookingTypeId: b.bookingTypeId,
      bookingTime: b.bookingTime,
      bookingEndTime: b.bookingEndTime,
      employeeId: b.employeeId,
      serviceIds: b.serviceIds,
      customerId: b.customerId,
      name: b.name,
      email: b.email,
      phone: b.phone,
      notes: b.notes,
      language: b.language,
      sendEmail: b.sendEmail,
      createdBy: req.user?.id,
    });
    return res.json({ message: "success", booking: booking.id });
  } catch (err: any) {
    return endpointBookingError(res, err);
  }
};

// Appointment with customer and services (default booking type)
router.post(
  "/v2/studio/:studioId/booking",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_CREATE]),
  managerCreateHandler("customer"),
);

// Internal booking such as block or vacation (non-default booking type)
router.post(
  "/v2/studio/:studioId/booking/other",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_CREATE_OTHER]),
  managerCreateHandler("other"),
);

// Read bookings by customer ID
router.get(
  "/studio/:studioId/booking/customer/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.CUSTOMER_HISTORY_READ]),
  async (req: any, res) => {
    try {
      const actor = req.user;
      const { id } = req.params;
      const { pageIndex, pageSize, deep, status } = req.query;
      const bookingService: BookingManagementService = diManagerV2.get(
        DiToken.BOOKING,
      );
      const bookings = await bookingService.getByCustomerId(
        actor.id,
        id,
        Number.parseInt(pageIndex),
        Number.parseInt(pageSize),
        status,
        deep === "true" || false,
      );
      return res.json(bookings);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);


// TODO(security): the handler reads studioId from the request body instead of :studioId, so the BOOKING_READ check below applies to a different studio than the one queried. Use req.params.studioId. Also part of the studio-ownership check sweep (wait-list PUT/DELETE, cancelBooking is public by id).
router.post(
  "/studio/:studioId/getBookingByDates",
  authenticateToken,
  authorizeRoles(["admin", "employee", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_READ]),
  async (req: any, res) => {
    try {
      const { from, to, employeeId, studioId } = req.body; // Expecting date in 'YYYY-MM-DD' format
      const error =
        isStringError(from, "from") ||
        isStringError(to, "to") ||
        isStringError(employeeId, "employeeId") ||
        isStringError(studioId, "studioId");
      if (error) return endpointError(res, error);

      // Define the start and end of the day for the given date
      const startDate = `${from} 00:00:00`;
      const endDate = `${to} 23:59:59`;

      // Get all booking types
      const bookingTypes = await BookingType.findAll({ where: { studioId } });

      const bookingTypeIds = bookingTypes.map((e) => e.id);
      const bookingTypeIdPlaceholders = bookingTypeIds.map(() => "?").join(",");

      // Query bookings within the date range using raw SQL
      let [bookings]: any = await pool.execute(
        `SELECT * FROM booking WHERE bookingTime < ? AND bookingEndTime >= ? AND status != 'cancel' AND employeeId = ? and bookingTypeId IN (${bookingTypeIdPlaceholders})`,
        [endDate, startDate, employeeId, ...bookingTypeIds],
      );
      bookings = bookings.map((b: any) => {
        let startTime = b?.bookingTime;
        let endTime = b?.bookingEndTime;
        if (startTime.split(" ")?.length === 1)
          startTime = `${startTime} 00:00:00`;
        if (endTime.split(" ")?.length === 1) endTime = `${endTime} 00:00:00`;
        return {
          ...b,
          bookingTime: startTime,
          bookingEndTime: endTime,
        };
      });
      const bookingIds = bookings.map((e: any) => e.id);
      let mapBookingServices: BookingService[] = [];
      let allServiceCatalogs: ServiceCatalog[] = [];
      let allServiceGroups: ServiceGroup[] = [];
      let allServices: Service[] = [];
      let employees: any = [];
      if (bookingIds?.length) {
        mapBookingServices = await BookingService.findAll({
          where: { bookingId: bookingIds },
          raw: true,
        });
      }

      if (mapBookingServices?.length) {
        allServices = await Service.findAll({
          where: { id: mapBookingServices.map((e) => e.serviceId) },
          raw: true,
        });
        allServiceGroups = await ServiceGroup.findAll({
          where: { id: allServices.map((service) => service.serviceGroupId) },
          raw: true,
        });
        allServiceCatalogs = await ServiceCatalog.findAll({
          where: { id: allServiceGroups.map((sg) => sg.serviceCatalogId) },
          raw: true,
        });
      }
      if (bookings.length)
        employees = await (User as any).findAll({
          where: { id: bookings.map((booking: any) => booking.employeeId) },
          raw: true,
        });
      bookings = bookings.map((booking: any) => {
        const serviceIdsOfBooking = new Set(
          mapBookingServices
            .filter((mbs) => mbs.bookingId === booking.id)
            .map((siob) => siob.serviceId),
        );
        const servicesOfBooking = allServices.filter((service) =>
          serviceIdsOfBooking.has(service.id),
        );
        const serviceGroupIdsOfBooking = new Set(
          servicesOfBooking.map((sob) => sob.serviceGroupId),
        );
        const serviceGroupsOfBooking = allServiceGroups.filter((sg) =>
          serviceGroupIdsOfBooking.has(sg.id),
        );
        const serviceCatalogIdsOfBooking = new Set(
          serviceGroupsOfBooking.map((sg) => sg.serviceCatalogId),
        );
        let serviceCatalogsOfBooking = allServiceCatalogs.filter((sc) =>
          serviceCatalogIdsOfBooking.has(sc.id),
        );
        // reconstructing
        const serviceCatalogsOfBookingDTO = serviceCatalogsOfBooking.map(
          (sc) => {
            const filteredServiceGroups = serviceGroupsOfBooking
              .filter((sg) => sg.serviceCatalogId === sc.id)
              .map((sg) => {
                const filteredServices = servicesOfBooking.filter(
                  (s) => s.serviceGroupId === sg.id,
                );
                return {
                  ...sg,
                  services: filteredServices,
                };
              });
            return {
              ...sc,
              serviceGroups: filteredServiceGroups,
            };
          },
        );

        const mapBookingEmployee = employees
          .filter((employee: any) => employee.id === booking.employeeId)
          ?.map((employee: any) => {
            return {
              ...employee,
              password: null,
              role: null,
              address: null,
            };
          })?.[0];

        return {
          ...booking,
          serviceCatalogs: serviceCatalogsOfBookingDTO,
          employee: mapBookingEmployee,
        };
      });

      return res.json({ success: true, bookings });
    } catch (error) {
      console.error("Error fetching bookings:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  },
);

/** @deprecated Use PUT /v2/studio/:studioId/booking/:id. Depends on the host timezone and does not check the studio; to be removed. */
router.put(
  "/studio/:studioId/booking/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_TIME_MANAGE]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const result = await bookingEditAdmin({ ...req.body, id });
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

/** @deprecated Use PUT /v2/studio/:studioId/booking/:id/note. This one also changes time and employee; to be removed. */
router.put(
  "/studio/:studioId/booking/:id/note",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_NOTE_MANAGE]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const result = await bookingEditAdmin({ ...req.body, id });
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Manager moves a booking. Body: bookingTime ("dd.mm.yyyy HH:mm" or "YYYY-MM-DD HH:mm"),
// sendNotification, optional employeeId and customerNotes. Only the start time changes;
// the end is start + the booking's stored duration.
router.put(
  "/v2/studio/:studioId/booking/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_TIME_MANAGE]),
  async (req: any, res) => {
    try {
      const { id, studioId } = req.params;
      const result = await bookingEditAdminV2({ ...req.body, id, studioId });
      return res.json(result);
    } catch (err: any) {
      return endpointBookingError(res, err);
    }
  },
);

// Manager edits the note only. Body: customerNotes.
router.put(
  "/v2/studio/:studioId/booking/:id/note",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_NOTE_MANAGE]),
  async (req: any, res) => {
    try {
      const { id, studioId } = req.params;
      const result = await bookingNoteEditAdminV2({
        id,
        studioId,
        customerNotes: req.body?.customerNotes,
      });
      return res.json(result);
    } catch (err: any) {
      return endpointBookingError(res, err);
    }
  },
);

/** @deprecated Use PUT /v2/studio/:studioId/booking/:bookingId/employee/:employeeId. Does not check that the booking belongs to the studio; to be removed. */
router.put(
  "/studio/:studioId/booking/:bookingId/employee/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_EMPLOYEE_MANAGE]),
  async (req: any, res) => {
    try {
      const { bookingId, employeeId } = req.params;
      const { sendNotification } = req.body;
      const actor = req.user;
      const bookingManagementService: BookingManagementService =
        await diManagerV2.get(DiToken.BOOKING);
      const result = await bookingManagementService.changeEmployee(
        bookingId,
        employeeId,
        actor,
        sendNotification,
      );
      return res.json(result);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

// Manager hands a booking to another team member. Body: sendNotification (boolean).
router.put(
  "/v2/studio/:studioId/booking/:bookingId/employee/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  authorizeStudioPermission([StudioPermission.BOOKING_EMPLOYEE_MANAGE]),
  async (req: any, res) => {
    try {
      const { studioId, bookingId, employeeId } = req.params;
      const result = await changeBookingEmployeeV2({
        bookingId,
        studioId,
        employeeId,
        sendNotification: req.body?.sendNotification,
      });
      return res.json(result);
    } catch (err: any) {
      return endpointBookingError(res, err);
    }
  },
);