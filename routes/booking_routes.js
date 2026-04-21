import express from "express";
import { Op } from "sequelize";
import { pool } from "../db/db.js";
import {
  BookingType,
  Service,
  ServiceExtra,
  Studio,
} from "../db/model_registry.js";
import { authenticateToken, authorizeRoles } from "../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
} from "../helper/endpoint_helper.js";
import {
  isArrayEmptyError,
  isStringError,
} from "../helper/endpoint_validator.js";
import {
  bookingEditAdmin,
  cancelBooking,
  create,
  createBooking,
  getAvailableTimeslots,
} from "../modules/booking/booking_service.js";
import { diManager, diManagerV2 } from "../main.js";
import { SERVICE_TOKEN } from "../modules/core/service-token.js";
import { getServicesTotalPriceAndDuration } from "../modules/service/service_service.js";
import { getServiceExtrasTotalPriceAndDuration } from "../modules/service-extra/service_extra.service.js";
import { EventTypes } from "../src/modules/events/event-types.js";
import { convertTZ } from "../helper/date_helper.js";

export const router = express.Router();

router.post("/available-timeslots", async (req, res) => {
  try {
    /** INPUT VALIDATION */
    const { serviceIds, date, studioId, excludeBookingIds, employeeIds } =
      req.body;
    const error =
      isArrayEmptyError(employeeIds, "employeeIds") ||
      isArrayEmptyError(serviceIds, "serviceIds") ||
      isStringError(date, "date") ||
      isStringError(studioId, "studioId");
    if (error) return endpointError(res, new Error(error));

    const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
    const validStudio = await studioService.studioValid(studioId);
    if (!validStudio) return res.json([]);

    // Validate services & serviceExtras:
    // - not internal
    // - must be existed
    const serviceObjs = await Service.findAll({
      where: { id: { [Op.in]: serviceIds } },
    });
    if (serviceObjs.some((s) => s.internal)) {
      return endpointBadRequest(res, "A service is internal");
    }
    const serviceExtraObjs = await ServiceExtra.findAll({
      where: { id: { [Op.in]: serviceIds } },
    });
    if (serviceExtraObjs.some((s) => s.internal)) {
      return endpointBadRequest(res, "A service extra is internal");
    }
    const services = serviceObjs.map((e) => e.get({ plain: true }));
    const serviceExtras = serviceExtraObjs.map((e) => e.get({ plain: true }));
    if (services.length + serviceExtras.length === 0) {
      return res.status(400).json({ error: "No valid services/extras found" });
    }

    // Validate if they are assigned to the employee
    const serviceEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EMPLOYEE,
    );
    const serviceExtraEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
    );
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
      const seMap = {};
      const seeMap = {};
      for (const e of se) seMap[e.serviceId] = e;
      for (const e of see) seeMap[e.serviceExtraId] = e;
      const studio = await Studio.findByPk(studioId);
      if (!studio) return endpointError(res, new Error("Studio not found"));
      /** END INPUT VALIDATION */

      // Get all required resources from the provided serviceIds
      const serviceResourceService = diManagerV2.get(
        SERVICE_TOKEN.SERVICE_RESOURCE,
      );
      const requiredResources =
        await serviceResourceService.getRequiredResourceByServiceIds(
          serviceIds,
        );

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
  } catch (error) {
    return endpointError(res, error);
  }
});

router.post(
  "/make-booking-admin",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const input = { ...req.body, createdBy: req?.user?.id };
      const result = await create(input);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

router.post("/make-booking", async (req, res) => {
  try {
    const input = { ...req.body };
    // Check for internal services or service extras
    const serviceIds = input.serviceIds || [];
    if (serviceIds.length > 0) {
      // Check Service
      const services = await Service.findAll({
        where: { id: { [Op.in]: serviceIds } },
        attributes: ["id", "internal"],
      });
      if (services.some((s) => s.internal)) {
        return endpointBadRequest(res, "Bad service id");
      }
      // Check ServiceExtra
      const serviceExtras = await ServiceExtra.findAll({
        where: { id: { [Op.in]: serviceIds } },
        attributes: ["id", "internal"],
      });
      if (serviceExtras.some((s) => s.internal)) {
        return endpointBadRequest(res, "Bad service id");
      }
    }
    const result = await createBooking(input);
    return res.json(result);
  } catch (error) {
    return endpointError(res, error);
  }
});

router.get(
  "/booking/customer/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const actor = req.user;
      const { id } = req.params;
      const { pageIndex, pageSize, deep, status } = req.query;
      const bookingService = diManager.get(SERVICE_TOKEN.BOOKING);
      const bookings = await bookingService.getByCustomerId(
        actor.id,
        id,
        Number.parseInt(pageIndex),
        Number.parseInt(pageSize),
        status,
        deep === "true" || false,
      );
      return res.json(bookings);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

router.post("/getBookingById", async (req, res) => {
  try {
    const { bookingId } = req.body;
    if (!bookingId)
      return res.status(400).json({ error: "Invalid booking id" });
    let [bookings] = await pool.execute(`SELECT * FROM booking WHERE id = ?`, [
      bookingId,
    ]);

    if (bookings?.length === 0) {
      return res.status(400).json({ error: "No booking found" });
    }
    bookings = bookings.map((b) => {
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
    let mapBookingServices = [];
    let allServiceCatalogs = [];
    let allServiceGroups = [];
    let allServices = [];
    let allServiceExtras = [];
    let employee = null;
    let studioEmployee = null;
    [mapBookingServices] = await pool.execute(
      `SELECT * FROM booking_service WHERE bookingId = ?`,
      [bookingId],
    );
    if (mapBookingServices?.length) {
      [allServices] = await pool.execute(
        `SELECT * FROM service WHERE id IN (${mapBookingServices
          .map((e) => `'${e.serviceId}'`)
          .join(",")})`,
      );
      [allServiceExtras] = await pool.execute(
        `SELECT * FROM serviceExtra WHERE id IN (${mapBookingServices
          .map((e) => `'${e.serviceId}'`)
          .join(",")})`,
      );
      if (allServices.length) {
        [allServiceGroups] = await pool.execute(
          `SELECT * FROM serviceGroup WHERE id IN (${allServices
            .map((service) => `'${service.serviceGroupId}'`)
            .join(",")})`,
        );
      }
      if (allServiceGroups.length) {
        [allServiceCatalogs] = await pool.execute(
          `SELECT * FROM serviceCatalog WHERE id IN (${allServiceGroups
            .map((serviceGroup) => `'${serviceGroup.serviceCatalogId}'`)
            .join(",")})`,
        );
      }
    }

    let studio;
    if (bookings.length) {
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const bookingTypeService = diManager.get(SERVICE_TOKEN.BOOKING_TYPE);
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );

      const booking = bookings[0];
      employee = await userService.getUserById(booking.employeeId);
      studio = await bookingTypeService.getStudioByBookingType(
        booking?.bookingTypeId,
      );
      studioEmployee = await studioEmployeeService.getByStudioEmployee(
        studio.id,
        employee.id,
      );
    }

    // se & see
    const serviceEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EMPLOYEE,
    );
    const serviceExtraEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
    );
    const serviceIds = mapBookingServices.map((e) => e.serviceId);
    const se = await serviceEmployeeService.getByServicesEmployees(serviceIds, [
      employee.id,
    ]);
    const see = await serviceExtraEmployeeService.getByServiceExtrasEmployees(
      serviceIds,
      [employee.id],
    );
    const seMap = {};
    const seeMap = {};
    for (const s of se) seMap[s.serviceId] = s;
    for (const se of see) seeMap[se.serviceExtraId] = se;

    bookings = bookings.map((booking) => {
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
      serviceCatalogsOfBooking = serviceCatalogsOfBooking.map((sc) => {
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
        serviceCatalogs: serviceCatalogsOfBooking,
        employee: {
          ...employee,
          relationship: studioEmployee,
        },
        studio,
      };
    });
    res.status(200).json(bookings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post(
  "/getBookingByDate",
  authenticateToken,
  authorizeRoles(["admin", "employee", "manager"]),
  async (req, res) => {
    try {
      const { date } = req.body; // Expecting date in 'YYYY-MM-DD' format

      if (!date) {
        return res.status(400).json({ error: "Date is required" });
      }

      // Define the start and end of the day for the given date
      const startDate = `${date} 00:00:00`;
      const endDate = `${date} 23:59:59`;

      // Query bookings within the date range using raw SQL
      let [bookings] = await pool.execute(
        "SELECT * FROM booking WHERE bookingTime BETWEEN ? AND ?",
        [startDate, endDate],
      );
      const bookingIds = bookings.map((e) => e.id);
      const [bookingServices] = await pool.execute(
        `SELECT * FROM booking_service WHERE bookingId IN (${bookingIds
          .map((e) => `'${e}'`)
          .join(",")})`,
      );
      const [allServices] = await pool.execute(
        `SELECT * FROM service WHERE id IN (${bookingServices
          .map((e) => `'${e.serviceId}'`)
          .join(",")})`,
      );
      const [employees] = await pool.execute(
        `SELECT * FROM user WHERE id IN (${bookings
          .map((booking) => `'${booking.employeeId}'`)
          .join(",")})`,
      );
      bookings = bookings.map((booking) => {
        const mapBookingServices = bookingServices
          .filter((bs) => bs.bookingId === booking.id)
          .map((bs) => bs.serviceId);
        const bookedServices = allServices.filter((service) =>
          mapBookingServices.includes(service.id),
        );
        const mapBookingEmployee = employees
          .filter((employee) => employee.id === booking.employeeId)
          ?.map((employee) => {
            return {
              ...employee,
              password: null,
              role: null,
              address: null,
            };
          })?.[0];
        return {
          ...booking,
          services: bookedServices,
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

router.post(
  "/getBookingByDates",
  authenticateToken,
  authorizeRoles(["admin", "employee", "manager"]),
  async (req, res) => {
    try {
      const { from, to, employeeId, studioId } = req.body; // Expecting date in 'YYYY-MM-DD' format
      const error =
        isStringError(from, "from") ||
        isStringError(to, "to") ||
        isStringError(employeeId, "employeeId") ||
        isStringError(studioId, "studioId");
      if (error) return endpointBadRequest(res, error);

      // Define the start and end of the day for the given date
      const startDate = `${from} 00:00:00`;
      const endDate = `${to} 23:59:59`;

      // Get all booking types
      const bookingTypes = await BookingType.findAll({ where: { studioId } });

      const bookingTypeIds = bookingTypes.map((e) => e.id);
      const bookingTypeIdPlaceholders = bookingTypeIds.map(() => "?").join(",");

      // Query bookings within the date range using raw SQL
      let [bookings] = await pool.execute(
        `SELECT * FROM booking WHERE bookingTime < ? AND bookingEndTime >= ? AND status != 'cancel' AND employeeId = ? and bookingTypeId IN (${bookingTypeIdPlaceholders})`,
        [endDate, startDate, employeeId, ...bookingTypeIds],
      );
      bookings = bookings.map((b) => {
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
      const bookingIds = bookings.map((e) => e.id);
      let mapBookingServices = [];
      let allServiceCatalogs = [];
      let allServiceGroups = [];
      let allServices = [];
      let employees = [];
      if (bookingIds?.length) {
        [mapBookingServices] = await pool.execute(
          `SELECT * FROM booking_service WHERE bookingId IN (${bookingIds
            .map((e) => `'${e}'`)
            .join(",")})`,
        );
      }

      if (mapBookingServices?.length) {
        [allServices] = await pool.execute(
          `SELECT * FROM service WHERE id IN (${mapBookingServices
            .map((e) => `'${e.serviceId}'`)
            .join(",")})`,
        );
        [allServiceGroups] = await pool.execute(
          `SELECT * FROM serviceGroup WHERE id IN (${allServices
            .map((service) => `'${service.serviceGroupId}'`)
            .join(",")})`,
        );
        [allServiceCatalogs] = await pool.execute(
          `SELECT * FROM serviceCatalog WHERE id IN (${allServiceGroups
            .map((serviceGroup) => `'${serviceGroup.serviceCatalogId}'`)
            .join(",")})`,
        );
      }
      if (bookings.length)
        [employees] = await pool.execute(
          `SELECT * FROM user WHERE id IN (${bookings
            .map((booking) => `'${booking.employeeId}'`)
            .join(",")})`,
        );
      bookings = bookings.map((booking) => {
        const serviceIdsOfBooking = mapBookingServices
          .filter((mbs) => mbs.bookingId === booking.id)
          .map((siob) => siob.serviceId);
        const servicesOfBooking = allServices.filter((service) =>
          serviceIdsOfBooking.includes(service.id),
        );
        const serviceGroupIdsOfBooking = servicesOfBooking.map(
          (sob) => sob.serviceGroupId,
        );
        const serviceGroupsOfBooking = allServiceGroups.filter((sg) =>
          serviceGroupIdsOfBooking.includes(sg.id),
        );
        const serviceCatalogIdsOfBooking = serviceGroupsOfBooking.map(
          (sg) => sg.serviceCatalogId,
        );
        let serviceCatalogsOfBooking = allServiceCatalogs.filter((sc) =>
          serviceCatalogIdsOfBooking.includes(sc.id),
        );
        // reconstructing
        serviceCatalogsOfBooking = serviceCatalogsOfBooking.map((sc) => {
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
        });

        const mapBookingEmployee = employees
          .filter((employee) => employee.id === booking.employeeId)
          ?.map((employee) => {
            return {
              ...employee,
              password: null,
              role: null,
              address: null,
            };
          })?.[0];

        return {
          ...booking,
          serviceCatalogs: serviceCatalogsOfBooking,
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

router.delete("/booking-cancle/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { sendNotification } = req.query;
    const updatedBooking = await cancelBooking(id, sendNotification === "true");
    return res.json(updatedBooking);
  } catch (err) {
    return endpointError(res, err);
  }
});

router.post(
  "/booking-edit-admin/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const result = await bookingEditAdmin({ ...req.body, id });
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

router.post(
  "/booking-edit/:bookingId/employee/:employeeId",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { bookingId, employeeId } = req.params;
      const { sendNotification } = req.body;
      const actor = req.user;
      const bookingManagementService = await diManager.get(
        SERVICE_TOKEN.BOOKING,
      );
      const result = await bookingManagementService.changeEmployee(
        bookingId,
        employeeId,
        actor,
        sendNotification,
      );
      return res.json(result);
    } catch (err) {
      return endpointError(res, err);
    }
  },
);

router.post("/booking-edit/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const [bookings] = await pool.execute(
      `
      SELECT * FROM booking WHERE id = ?`,
      [id],
    );
    if (bookings?.length === 0) {
      res.status(403).json({ message: "Booking not found" });
      return;
    }
    const { bookingTime, employeeId } = req.body;
    if (!bookingTime) {
      res.status(403).json({ message: "bookingTime required" });
      return;
    }

    const startTime = new Date(`${bookingTime}Z`);
    const endTime = new Date(startTime);
    endTime.setMinutes(
      startTime.getMinutes() + bookings?.[0]?.bookingDurationInMinutes,
    );

    const bookingEmployeeId = bookings[0]?.employeeId;
    if (!bookingEmployeeId)
      return endpointBadRequest(res, "Can't find team member");

    const bookingTypeService = diManager.get(SERVICE_TOKEN.BOOKING_TYPE);
    const studio = await bookingTypeService.getStudioByBookingType(
      bookings[0].bookingTypeId,
    );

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
    const studioEmployeeWorkingTimeService = diManager.get(
      SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME,
    );
    const outsideWorkingHours =
      await studioEmployeeWorkingTimeService.isTimeOutsideShift(
        studio.id,
        employeeId,
        studioProposeTime,
      );
    if (outsideWorkingHours)
      return endpointBadRequest(res, "Outside business hours");

    const studioEmployeeService = diManager.get(SERVICE_TOKEN.STUDIO_EMPLOYEE);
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
    let [existingBookings] = await pool.execute(
      `SELECT bookingTime, bookingDurationInMinutes FROM booking SQL_NO_CACHE WHERE DATE(bookingTime) = ? AND id != ? and status = 'open' AND employeeId = ? AND bookingTypeId IN(${placeholderIds})`,
      [
        startTime.toISOString().split("T")[0],
        id,
        employeeId,
        ...bookingTypeIds,
      ],
    );

    const conflict = existingBookings.some((booking) => {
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

    const [bookingService] = await pool.execute(
      `SELECT * FROM booking_service WHERE bookingId = ?`,
      [bookings?.[0].id],
    );

    const serviceIds = bookingService.map((e) => e.serviceId);
    const servicesData = await getServicesTotalPriceAndDuration(
      serviceIds,
      employeeId,
    );
    const serviceExtrasData = await getServiceExtrasTotalPriceAndDuration(
      serviceIds,
      employeeId,
    );
    const totalPrice = servicesData.totalPrice + serviceExtrasData.totalPrice;
    const totalDuration =
      servicesData.totalDuration + serviceExtrasData.totalDuration;
    const [employees] = await pool.execute(`SELECT * FROM user WHERE id = ?`, [
      employeeId,
    ]);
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
    const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
    eventBusService.emit(EventTypes.Booking.Rescheduled, {
      booking,
      oldTimeStr: booking.bookingTime,
      newTimeStr: bookingTime,
      oldEmployeeId: bookingEmployeeId,
      newEmployeeId: employeeId,
    });
    res.status(200).json({ message: "success", booking: id });
  } catch (err) {
    console.log("Edit booking failed", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});
