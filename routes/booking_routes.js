import express from "express";
import { pool } from "../db/db.js";
import { authenticateToken, authorizeRoles } from "../helper/authentication.js";
import {
  endpointBadRequest,
  endpointBoolean,
  endpointError,
  endpointSuccess,
} from "../helper/endpoint_helper.js";
import {
  sendBookingCancel,
  sendBookingCancelToAdmin,
  sendBookingEditConfirmation,
  sendBookingEditConfirmationAdmin,
} from "../helper/mailSender.js";
import {
  bookingEditAdmin,
  cancelBooking,
  create,
  createBooking,
  getAvailableTimeslots,
  getISOWeekDate,
} from "../modules/booking/booking_service.js";
import {
  Booking,
  Service,
  ServiceExtra,
  Studio,
} from "../db/model_registry.js";
import { col, fn, Op, where } from "sequelize";
import {
  isArrayEmptyError,
  isStringError,
} from "../helper/endpoint_validator.js";

export const router = express.Router();

router.post("/available-timeslots", async (req, res) => {
  try {
    /** INPUT VALIDATION */
    const { serviceIds, date, studioId } = req.body;
    const error =
      isArrayEmptyError(serviceIds, "serviceIds") ||
      isStringError(date, "date") ||
      isStringError(studioId, "studioId");
    if (error) return endpointError(res, new Error(error));

    // Check for internal services or service extras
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

    let studio = await Studio.findByPk(studioId);
    if (!studio) return endpointError(res, new Error("Studio not found"));
    /** END INPUT VALIDATION */

    studio = studio.get({ plain: true });

    const totalDuration =
      services.reduce((sum, service) => sum + service.durationInMinutes, 0) +
      serviceExtras.reduce((sum, s) => sum + s.durationInMinutes, 0);

    // Fetch existing bookings for the given date
    // const [bookings] = await pool.execute(
    //   "SELECT bookingTime, bookingEndTime, bookingDurationInMinutes FROM booking SQL_NO_CACHE WHERE DATE(bookingTime) = ? AND status = 'open'",
    //   [new Date(date).toISOString().split("T")[0]]
    // );
    // // Generate all possible start times
    // const interval = 15; // 5-minute shifts
    // const availableSlots = [];

    // const onlyDate = new Date(date).toISOString().split("T")[0];
    // const weekDate = getISOWeekDate(date);

    // const STORE_OPENING_TIME = parseInt(
    //   studio[`${weekDate.isoDayTxt}OpeningTime`]?.slice(0, 2)
    // );
    // const STORE_CLOSING_TIME = parseInt(
    //   studio[`${weekDate.isoDayTxt}ClosingTime`]?.slice(0, 2)
    // );

    // if (STORE_OPENING_TIME === 0 && STORE_CLOSING_TIME === 0) {
    //   return res.json({ availableSlots: [] });
    // }

    // const storeOpeningTime = new Date(onlyDate);
    // storeOpeningTime.setUTCHours(STORE_OPENING_TIME);
    // const storeClosingTime = new Date(onlyDate);
    // storeClosingTime.setUTCHours(STORE_CLOSING_TIME);
    // for (
    //   let hour = parseInt(STORE_OPENING_TIME);
    //   hour < parseInt(STORE_CLOSING_TIME);
    //   hour++
    // ) {
    //   for (let minute = 0; minute <= 59; minute += interval) {
    //     const possibleStartTime = new Date(`${onlyDate}T00:00:00.000Z`);

    //     possibleStartTime.setUTCHours(hour);
    //     possibleStartTime.setUTCMinutes(minute);
    //     const possibleEndTime = new Date(possibleStartTime);
    //     possibleEndTime.setUTCMinutes(
    //       possibleEndTime.getUTCMinutes() + totalDuration
    //     );
    //     // Check if slot is available
    //     const conflicts = bookings.some((booking) => {
    //       const bookingStart = new Date(`${booking.bookingTime}Z`);
    //       const bookingEnd = new Date(bookingStart);
    //       bookingEnd.setUTCMinutes(
    //         bookingEnd.getUTCMinutes() + booking.bookingDurationInMinutes
    //       );
    //       return !(
    //         possibleEndTime.getTime() <= bookingStart.getTime() ||
    //         possibleStartTime.getTime() >= bookingEnd.getTime()
    //       );
    //     });

    //     if (!conflicts) {
    //       if (
    //         possibleStartTime.getTime() >= storeOpeningTime.getTime() &&
    //         possibleEndTime.getTime() <= storeClosingTime.getTime()
    //       ) {
    //         availableSlots.push(possibleStartTime.toISOString());
    //       }
    //     }
    //   }
    // }

    const availableSlots = await getAvailableTimeslots(
      serviceIds,
      date,
      totalDuration,
      studioId
    );
    return res.json({ availableSlots });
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
      const result = await create(input, true);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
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

    let mapBookingServices = [];
    let allServiceCatalogs = [];
    let allServiceGroups = [];
    let allServices = [];
    let allServiceExtras = [];
    let employees = [];
    [mapBookingServices] = await pool.execute(
      `SELECT * FROM booking_service WHERE bookingId = ?`,
      [bookingId]
    );
    if (mapBookingServices?.length) {
      [allServices] = await pool.execute(
        `SELECT * FROM service WHERE id IN (${mapBookingServices
          .map((e) => `'${e.serviceId}'`)
          .join(",")})`
      );
      [allServiceExtras] = await pool.execute(
        `SELECT * FROM serviceExtra WHERE id IN (${mapBookingServices
          .map((e) => `'${e.serviceId}'`)
          .join(",")})`
      );
      if (allServices.length) {
        [allServiceGroups] = await pool.execute(
          `SELECT * FROM serviceGroup WHERE id IN (${allServices
            .map((service) => `'${service.serviceGroupId}'`)
            .join(",")})`
        );
      }
      if (allServiceGroups.length) {
        [allServiceCatalogs] = await pool.execute(
          `SELECT * FROM serviceCatalog WHERE id IN (${allServiceGroups
            .map((serviceGroup) => `'${serviceGroup.serviceCatalogId}'`)
            .join(",")})`
        );
      }
    }
    if (bookings.length)
      [employees] = await pool.execute(
        `SELECT * FROM user WHERE id IN (${bookings
          .map((booking) => `'${booking.employeeId}'`)
          .join(",")})`
      );
    bookings = bookings.map((booking) => {
      const serviceIdsOfBooking = mapBookingServices
        .filter((mbs) => mbs.bookingId === booking.id)
        .map((siob) => siob.serviceId);

      const servicesOfBooking = allServices.filter((service) =>
        serviceIdsOfBooking.includes(service.id)
      );
      const serviceExtrasOfBooking = allServiceExtras.filter((serviceExtra) =>
        serviceIdsOfBooking.includes(serviceExtra.id)
      );
      const serviceGroupIdsOfBooking = servicesOfBooking.map(
        (sob) => sob.serviceGroupId
      );
      const serviceGroupsOfBooking = allServiceGroups.filter((sg) =>
        serviceGroupIdsOfBooking.includes(sg.id)
      );
      const serviceCatalogIdsOfBooking = serviceGroupsOfBooking.map(
        (sg) => sg.serviceCatalogId
      );
      let serviceCatalogsOfBooking = allServiceCatalogs.filter((sc) =>
        serviceCatalogIdsOfBooking.includes(sc.id)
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
                  (se) => se.serviceId === s.id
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
        [startDate, endDate]
      );
      const bookingIds = bookings.map((e) => e.id);
      const [bookingServices] = await pool.execute(
        `SELECT * FROM booking_service WHERE bookingId IN (${bookingIds
          .map((e) => `'${e}'`)
          .join(",")})`
      );
      const [allServices] = await pool.execute(
        `SELECT * FROM service WHERE id IN (${bookingServices
          .map((e) => `'${e.serviceId}'`)
          .join(",")})`
      );
      const [employees] = await pool.execute(
        `SELECT * FROM user WHERE id IN (${bookings
          .map((booking) => `'${booking.employeeId}'`)
          .join(",")})`
      );
      bookings = bookings.map((booking) => {
        const mapBookingServices = bookingServices
          .filter((bs) => bs.bookingId === booking.id)
          .map((bs) => bs.serviceId);
        const bookedServices = allServices.filter((service) =>
          mapBookingServices.includes(service.id)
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
  }
);

router.post(
  "/getBookingByDates",
  authenticateToken,
  authorizeRoles(["admin", "employee", "manager"]),
  async (req, res) => {
    try {
      const { from, to } = req.body; // Expecting date in 'YYYY-MM-DD' format
      if (!from) return res.status(400).json({ error: "from is required" });
      if (!to) return res.status(400).json({ error: "to is required" });

      // Define the start and end of the day for the given date
      const startDate = `${from} 00:00:00`;
      const endDate = `${to} 23:59:59`;

      // Query bookings within the date range using raw SQL
      let [bookings] = await pool.execute(
        "SELECT * FROM booking WHERE bookingTime BETWEEN ? AND ? AND status != 'cancel'",
        [startDate, endDate]
      );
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
            .join(",")})`
        );
      }

      if (mapBookingServices?.length) {
        [allServices] = await pool.execute(
          `SELECT * FROM service WHERE id IN (${mapBookingServices
            .map((e) => `'${e.serviceId}'`)
            .join(",")})`
        );
        [allServiceGroups] = await pool.execute(
          `SELECT * FROM serviceGroup WHERE id IN (${allServices
            .map((service) => `'${service.serviceGroupId}'`)
            .join(",")})`
        );
        [allServiceCatalogs] = await pool.execute(
          `SELECT * FROM serviceCatalog WHERE id IN (${allServiceGroups
            .map((serviceGroup) => `'${serviceGroup.serviceCatalogId}'`)
            .join(",")})`
        );
      }
      if (bookings.length)
        [employees] = await pool.execute(
          `SELECT * FROM user WHERE id IN (${bookings
            .map((booking) => `'${booking.employeeId}'`)
            .join(",")})`
        );
      bookings = bookings.map((booking) => {
        const serviceIdsOfBooking = mapBookingServices
          .filter((mbs) => mbs.bookingId === booking.id)
          .map((siob) => siob.serviceId);
        const servicesOfBooking = allServices.filter((service) =>
          serviceIdsOfBooking.includes(service.id)
        );
        const serviceGroupIdsOfBooking = servicesOfBooking.map(
          (sob) => sob.serviceGroupId
        );
        const serviceGroupsOfBooking = allServiceGroups.filter((sg) =>
          serviceGroupIdsOfBooking.includes(sg.id)
        );
        const serviceCatalogIdsOfBooking = serviceGroupsOfBooking.map(
          (sg) => sg.serviceCatalogId
        );
        let serviceCatalogsOfBooking = allServiceCatalogs.filter((sc) =>
          serviceCatalogIdsOfBooking.includes(sc.id)
        );
        // reconstructing
        serviceCatalogsOfBooking = serviceCatalogsOfBooking.map((sc) => {
          const filteredServiceGroups = serviceGroupsOfBooking
            .filter((sg) => sg.serviceCatalogId === sc.id)
            .map((sg) => {
              const filteredServices = servicesOfBooking.filter(
                (s) => s.serviceGroupId === sg.id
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
  }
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
  }
);

router.post("/booking-edit/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const [bookings] = await pool.execute(
      `
      SELECT * FROM booking WHERE id = ?`,
      [id]
    );
    if (bookings?.length === 0) {
      res.status(403).json({ message: "Booking not found" });
      return;
    }
    const { bookingTime } = req.body;
    if (!bookingTime) {
      res.status(403).json({ message: "bookingTime required" });
      return;
    }

    const startTime = new Date(`${bookingTime}Z`);
    const endTime = new Date(startTime);
    endTime.setMinutes(
      startTime.getMinutes() + bookings?.[0]?.bookingDurationInMinutes
    );

    // Check for conflicts
    let [existingBookings] = await pool.execute(
      "SELECT bookingTime, bookingDurationInMinutes FROM booking SQL_NO_CACHE WHERE DATE(bookingTime) = ? AND id != ?",
      [startTime.toISOString().split("T")[0], id]
    );
    const conflict = existingBookings.some((booking) => {
      const bookingStart = new Date(`${booking.bookingTime}Z`);
      const bookingEnd = new Date(bookingStart);
      bookingEnd.setUTCMinutes(
        bookingEnd.getUTCMinutes() + booking.bookingDurationInMinutes
      );
      return !(
        endTime.getTime() <= bookingStart.getTime() ||
        startTime.getTime() >= bookingEnd.getTime()
      );
    });
    if (conflict) {
      return res.status(400).json({ error: "Time slot not available" });
    }

    const [bookingService] = await pool.execute(
      `SELECT * FROM booking_service WHERE bookingId = ?`,
      [bookings?.[0].id]
    );

    const ids = bookingService.map((e) => `'${e.serviceId}'`).join(",");
    const [services] = await pool.execute(
      `SELECT * FROM service WHERE id IN (
        ${ids}
      )`
    );
    const [employees] = await pool.execute(`SELECT * FROM user WHERE id = ?`, [
      bookings?.[0]?.employeeId,
    ]);
    const booking = {
      ...bookings[0],
      totalPrice: services.reduce((acc, curr) => acc + curr.price, 0),
      employee: employees?.[0] ?? {},
    };
    const newStartTime = new Date(`${bookingTime}Z`);
    const newEndTime = new Date(newStartTime);
    newEndTime.setUTCMinutes(
      newEndTime.getUTCMinutes() + booking.bookingDurationInMinutes
    );
    await pool.execute(
      "UPDATE booking SET bookingTime = ?, bookingEndTime = ? WHERE id = ?",
      [bookingTime, newEndTime.toISOString().slice(0, 19).replace("T", " "), id]
    );

    sendBookingEditConfirmation(
      [booking.customerEmail],
      "Booking rescheduled",
      booking,
      startTime.toISOString()
    );
    sendBookingEditConfirmationAdmin(
      [
        process.env.DURI_ADMIN_EMAIL,
        process.env.DURI_MANAGER_EMAIL,
        employees?.[0]?.email,
      ],
      "Booking rescheduled",
      booking,
      startTime.toISOString()
    );
    res.status(200).json({ message: "success", booking: id });
  } catch (err) {
    console.log("Edit booking failed", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});
