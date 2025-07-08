import express from "express";
import { pool } from "../db/db.js";
import { v4 as uuidv4 } from "uuid";
import { authenticateToken, authorizeRoles } from "../helper/authentication.js";
import {
  sendBookingConfirmationEmail,
  sendBookingConfirmationEmailAdmin,
  sendBookingCancelToAdmin,
  sendBookingCancel,
  sendBookingEditConfirmation,
  sendBookingEditConfirmationAdmin,
} from "../helper/mailSender.js";
import { endpointBoolean, endpointError } from "../helper/endpoint_helper.js";
import { create } from "../modules/booking/booking_service.js";
import { getBookingTypeById } from "../modules/booking-type/booking-type.service.js";
import { isStringError } from "../helper/endpoint_validator.js";

export const router = express.Router();

router.post("/available-timeslots", async (req, res) => {
  try {
    const { serviceIds, date } = req.body;
    if (
      !serviceIds ||
      !Array.isArray(serviceIds) ||
      serviceIds.length === 0 ||
      !date
    ) {
      return res.status(400).json({ error: "Missing serviceIds or date" });
    }

    // Fetch the total duration required for selected services
    let serviceIdsString = "";
    serviceIds.forEach((id, index) => {
      serviceIdsString += `'${id}'`;
      if (index < serviceIds.length - 1) serviceIdsString += ",";
    });
    const [services] = await pool.execute(
      `SELECT id, durationInMinutes FROM service WHERE id IN (${serviceIdsString})`,
      []
    );

    if (services.length === 0) {
      return res.status(400).json({ error: "No valid services found" });
    }

    const totalDuration = services.reduce(
      (sum, service) => sum + service.durationInMinutes,
      0
    );

    // Fetch existing bookings for the given date
    const [bookings] = await pool.execute(
      "SELECT bookingTime, bookingEndTime, bookingDurationInMinutes FROM booking SQL_NO_CACHE WHERE DATE(bookingTime) = ?",
      [new Date(date).toISOString().split("T")[0]]
    );
    // Generate all possible start times
    const interval = 15; // 5-minute shifts
    const availableSlots = [];

    const onlyDate = new Date(date).toISOString().split("T")[0];
    const STORE_OPENING_TIME = 10;
    const STORE_CLOSING_TIME = 18;
    const storeOpeningTime = new Date(
      `${onlyDate}T${STORE_OPENING_TIME}:00:00.000Z`
    );
    const storeClosingTime = new Date(
      `${onlyDate}T${STORE_CLOSING_TIME}:00:00.000Z`
    );
    for (let hour = STORE_OPENING_TIME; hour < STORE_CLOSING_TIME; hour++) {
      for (let minute = 0; minute <= 59; minute += interval) {
        const possibleStartTime = new Date(`${onlyDate}T00:00:00.000Z`);        
        possibleStartTime.setUTCHours(hour);
        possibleStartTime.setUTCMinutes(minute);
        const possibleEndTime = new Date(possibleStartTime);
        possibleEndTime.setUTCMinutes(
          possibleEndTime.getUTCMinutes() + totalDuration
        );
        // Check if slot is available
        const conflicts = bookings.some((booking) => {
          const bookingStart = new Date(`${booking.bookingTime}Z`);
          const bookingEnd = new Date(bookingStart);
          bookingEnd.setUTCMinutes(
            bookingEnd.getUTCMinutes() + booking.bookingDurationInMinutes
          );
          return !(
            possibleEndTime.getTime() <= bookingStart.getTime() ||
            possibleStartTime.getTime() >= bookingEnd.getTime()
          );
        });

        if (!conflicts) {
          if (
            possibleStartTime.getTime() >= storeOpeningTime.getTime() &&
            possibleEndTime.getTime() <= storeClosingTime.getTime()
          ) {
            availableSlots.push(possibleStartTime.toISOString());
          }
        }
      }
    }

    res.json({ availableSlots });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post(
  "/make-booking-admin",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const input = { ...req.body };
      const result = await create(input, true);
      return endpointBoolean(res, result);
    } catch (err) {
      return endpointError(res, err);
    }
  }
);

router.post("/make-booking", async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      notes,
      bookingTime,
      customerId,
      serviceIds,
      employeeId,
      bookingTypeId
    } = req.body;
    const bookingType = await getBookingTypeById(bookingTypeId);
    // Input validation
    let error =
      isStringError(bookingTime, "bookingTime") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(bookingTypeId, "bookingTypeId");

    if (error) return Promise.reject(new Error(error));


    if (!name) return res.status(400).json({ error: "Invalid name" });
    if (!email) return res.status(400).json({ error: "Invalid email" });
    if (!phone) return res.status(400).json({ error: "Invalid phone" });
    if (!bookingTime)
      return res.status(400).json({ error: "Invalid booking time" });
    if (!employeeId)
      return res.status(400).json({ error: "Invalid employee id" });
    if (!serviceIds || !Array.isArray(serviceIds) || serviceIds.length === 0) {
      return res.status(400).json({ error: "Invalid serviceIds" });
    }

    const [employees] = await pool.execute(`SELECT * FROM user WHERE id = ?`, [
      employeeId,
    ]);
    if (employees.length === 0) {
      return res.status(403).json({ error: "Employee not found" });
    }
    // Compute total duration
    let serviceIdsString = "";
    serviceIds.forEach((id, index) => {
      serviceIdsString += `'${id}'`;
      if (index < serviceIds.length - 1) serviceIdsString += ",";
    });
    const [services] = await pool.execute(
      `SELECT id, durationInMinutes, price FROM service WHERE id IN (${serviceIdsString})`,
      []
    );

    if (services.length === 0) {
      return res.status(400).json({ error: "No valid services found" });
    }

    const totalDuration = services.reduce(
      (sum, service) => sum + service.durationInMinutes,
      0
    );
    const totalPrice = services.reduce(
      (sum, service) => sum + service.price,
      0
    );
    const startTime = new Date(`${bookingTime}Z`);

    const endTime = new Date(startTime);
    endTime.setMinutes(startTime.getMinutes() + totalDuration);
    // Check for conflicts
    let [existingBookings] = await pool.execute(
      "SELECT bookingTime, bookingDurationInMinutes FROM booking SQL_NO_CACHE WHERE DATE(bookingTime) = ?",
      [startTime.toISOString().split("T")[0]]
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

    // Insert booking
    const generatedBookingId = uuidv4();
    await pool.execute(
      "INSERT INTO booking (id, customerName, customerEmail, customerPhone, customerNotes, bookingTime, bookingEndTime, bookingDurationInMinutes, bookingTotalPrice, customerId, paymentType, paymentStatus, employeeId, bookingTypeId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Vor Ort', 'pending', ?, ?)",
      [
        generatedBookingId,
        name,
        email,
        phone,
        notes,
        startTime.toISOString().slice(0, 19).replace("T", " "),
        endTime.toISOString().slice(0, 19).replace("T", " "),
        totalDuration,
        totalPrice,
        customerId,
        employeeId,
        bookingTypeId
      ]
    );

    serviceIds.forEach(async (id) => {
      await pool.execute(
        `INSERT INTO booking_service (id, bookingId, serviceId) VALUES (UUID(), ?, ?)`,
        [generatedBookingId, id]
      );
    });

    const emailBookingObj = {
      generatedBookingId,
      name,
      email,
      phone,
      notes,
      startTime,
      totalDuration,
      customerId,
      employeeId,
    };
    sendBookingConfirmationEmail(
      email,
      "Thank you for your booking!",
      emailBookingObj
    );
    sendBookingConfirmationEmailAdmin(
      [
        employees?.[0].email,
        process.env.DURI_MANAGER_EMAIL,
        process.env.DURI_ADMIN_EMAIL,
      ],
      "Có lịch hẹn mới!",
      emailBookingObj
    );
    res.json({ message: "Booking successful", booking: generatedBookingId });
  } catch (error) {
    res.status(500).json({ error: error.message });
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
        "SELECT * FROM booking WHERE bookingTime BETWEEN ? AND ?",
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
    const [rows] = await pool.execute(
      `
      SELECT * FROM booking WHERE id = ?`,
      [id]
    );
    if (rows?.length === 0) {
      res.status(403).json({ message: "Booking not found" });
      return;
    }

    const [bookingService] = await pool.execute(
      `SELECT * FROM booking_service WHERE bookingId = ?`,
      [rows?.[0].id]
    );

    const ids = bookingService.map((e) => `'${e.serviceId}'`).join(",");
    const [services] = await pool.execute(
      `SELECT * FROM service WHERE id IN (
        ${ids}
      )`
    );
    if (rows[0].status === "cancel") {
      res.status(403).json({ message: "Booking is already cancelled" });
      return;
    }
    const [employees] = await pool.execute(`SELECT * FROM user WHERE id = ?`, [
      rows[0]?.employeeId,
    ]);
    const booking = {
      ...rows[0],
      totalPrice: services.reduce((acc, curr) => acc + curr.price, 0),
      employee: employees?.[0] ?? {},
    };
    sendBookingCancelToAdmin(
      [
        process.env.DURI_ADMIN_EMAIL,
        process.env.DURI_MANAGER_EMAIL,
        employees?.[0]?.email,
      ],
      "Booking cancelled",
      booking
    );
    sendBookingCancel([booking.customerEmail], "Booking cancelled", booking);

    await pool.execute(`UPDATE booking SET status = 'cancel' WHERE id = ?`, [
      rows[0]?.id,
    ]);
    res.status(200).json({ message: "Success" });
  } catch (err) {
    console.log("Cancelling booking failed", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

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
    await pool.execute("UPDATE booking SET bookingTime = ? WHERE id = ?", [
      bookingTime,
      id,
    ]);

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
