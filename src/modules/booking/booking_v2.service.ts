import { Temporal } from "@js-temporal/polyfill";
import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { LockTimeoutError, withNamedLock } from "../../../db/named_lock.js";
import {
  isArrayEmptyError,
  isArrayError,
  isStringError,
} from "../../../helper/endpoint_validator.js";
import {
  computeAvailableSlots,
  hasConflict,
  hasEnoughResources,
} from "../../../helper/slot_calculator.js";
import {
  dayName,
  dayRange,
  dbValueToLocal,
  localToApiString,
  localToDbValue,
  localToGermanString,
  nowInTimezone,
  parseLocalDate,
  parseLocalDateTime,
  parseTimeOfDay,
} from "../../../helper/studio_time.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { getUserById } from "../../../modules/user/user_service.js";
import { LANGUAGE } from "../../enums/language.enum.js";
import { BookingType } from "../booking-type/booking-type.model.js";
import { Customer } from "../customers/customer/customer.model.js";
import {
  CustomerSystemTag,
  CustomerTagType,
} from "../customers/customer-tag/customer-tag.model.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StatusError } from "../errors/status-error.js";
import { EventTypes } from "../events/event-types.js";
import { ServiceExtra } from "../service/service-extra/service_extra_model.js";
import { Service } from "../service/service/service_model.js";
import { ServiceEmployeeService } from "../studio/service-employee/service-employee.service.js";
import { ServiceExtraEmployeeService } from "../studio/service-extra-employee/service-extra-employee.service.js";
import { Studio } from "../studio/studio_model.js";
import { BookingService } from "./booking-service/booking_service_model.js";
import {
  Booking,
  BookingPaymentStatus,
  BookingStatus,
} from "./booking_model.js";
import type { ServiceResourceService } from "../resource/service-resource/service-resource.service.js";
import type { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import type { ServiceService } from "../service/service/service_service.js";
import type { StudioEmployeeWorkingTimeService } from "../studio-employee-working-time/studio-employee-working-time.service.js";
import type { StudioService } from "../studio/studio_service.js";

export const DEFAULT_TIMEZONE = "Europe/Berlin";

// The password hash must never travel with an employee on the event bus
export function publicUser(user: any) {
  const plain =
    typeof user?.get === "function" ? user.get({ plain: true }) : { ...user };
  delete plain.password;
  return plain;
}

/** Error with an HTTP status, so routes can answer 400 for bad input and 500 otherwise. */
export class BookingV2Error extends StatusError {
  constructor(message: string, status = 500) {
    super(message, status);
    this.name = "BookingV2Error";
  }
}

/**
 * Checking whether a slot is free and booking it must be one atomic step per studio:
 * otherwise two simultaneous requests both see the slot free and both book it. Resources
 * are shared by all employees of a studio, so the lock is per studio, not per employee.
 * Only customer bookings and reschedules take it; managers may overlap on purpose.
 */
export async function withStudioBookingLock<T>(
  studioId: string,
  fn: () => Promise<T>,
): Promise<T> {
  // Lock names are global on a database server, so the database name is part of it
  const name = `bk:${(process.env.DB_NAME ?? "").slice(0, 12)}:${studioId}`;
  try {
    return await withNamedLock(name, fn);
  } catch (err) {
    if (err instanceof LockTimeoutError)
      throw new BookingV2Error("Server busy, please try again", 503);
    throw err;
  }
}

export interface BusyBooking {
  id: string;
  employeeId: string;
  bookingTime: Date;
  bookingEndTime: Date;
  bookingDurationInMinutes: number;
}

// Open bookings of a studio that touch the given studio-local day.
// All studio booking types are included so resource usage is counted consistently.
export async function loadStudioBookingsForDay(
  bookingTypeIds: string[],
  day: ReturnType<typeof parseLocalDate>,
  excludeIds: string[] = [],
): Promise<BusyBooking[]> {
  if (!bookingTypeIds.length) return [];
  const { start, end } = dayRange(day);
  const conditions: any[] = [
    { bookingTime: { [Op.lt]: localToDbValue(end) } },
    // Internal bookings (e.g. vacation) can span many days; legacy rows may have no end time
    {
      [Op.or]: [
        { bookingEndTime: { [Op.gt]: localToDbValue(start) } },
        { bookingEndTime: null },
      ],
    },
    { status: BookingStatus.OPEN },
    { bookingTypeId: { [Op.in]: bookingTypeIds } },
  ];
  if (excludeIds.length) conditions.push({ id: { [Op.notIn]: excludeIds } });

  return (await Booking.findAll({
    attributes: [
      "id",
      "employeeId",
      "bookingTime",
      "bookingEndTime",
      "bookingDurationInMinutes",
    ],
    where: { [Op.and]: conditions },
    raw: true,
  })) as unknown as BusyBooking[];
}

export function toBusyIntervals(bookings: BusyBooking[]) {
  return bookings.map((b) => {
    const start = dbValueToLocal(new Date(b.bookingTime));
    const end = b.bookingEndTime
      ? dbValueToLocal(new Date(b.bookingEndTime))
      : start.add({ minutes: b.bookingDurationInMinutes });
    return { start, end };
  });
}

export async function getEmployeeShift(
  studioId: string,
  employeeId: string,
  day: ReturnType<typeof parseLocalDate>,
) {
  const workingTimeService: StudioEmployeeWorkingTimeService = diManagerV2.get(
    DiToken.StudioEmployeeWorkingTime,
  );
  const shift = (
    await workingTimeService.getBusinessHoursByStudioEmployee(
      studioId,
      employeeId,
    )
  )
    .map((e: any) => e.get({ plain: true }))
    .find((e: any) => e.dayOfWeek === dayName(day));
  if (!shift) return null;
  return {
    start: parseTimeOfDay(shift.startTime),
    end: parseTimeOfDay(shift.endTime),
  };
}

// Resources the requested services need, and how much of them every studio booking
// (all employees) already uses. Only resources the services need are kept.
export async function loadResourceContext(
  requiredResources: any,
  studioBookings: BusyBooking[],
) {
  const required: { [id: string]: { stock: number; required: number } } = {};
  for (const [id, r] of Object.entries<any>(requiredResources)) {
    required[id] = { stock: r.resource.quantity, required: r.required };
  }
  const usage: {
    start: ReturnType<typeof parseLocalDateTime>;
    end: ReturnType<typeof parseLocalDateTime>;
    used: { [id: string]: number };
  }[] = [];
  const ids = Object.keys(required);
  if (!ids.length) return { required, usage };

  const serviceResourceService: ServiceResourceService = diManagerV2.get(
    DiToken.SERVICE_RESOURCE,
  );
  const intervals = toBusyIntervals(studioBookings);
  for (const [i, booking] of studioBookings.entries()) {
    const usedByBooking: any =
      await serviceResourceService.getUsedResourcesByBooking(booking.id);
    const used: { [id: string]: number } = {};
    for (const id of ids) if (usedByBooking[id]) used[id] = usedByBooking[id].need;
    if (Object.keys(used).length) usage.push({ ...intervals[i]!, used });
  }
  return { required, usage };
}

/**
 * An employee can only be booked for services (and extras) assigned to them, the same
 * rule the availability endpoint applies. Without it a client could book any employee
 * for any service by calling the booking endpoint directly.
 */
export async function employeeProvidesServices(
  serviceIds: string[],
  employeeId: string,
) {
  const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
    DiToken.SERVICE_EMPLOYEE,
  );
  const serviceExtraEmployeeService: ServiceExtraEmployeeService =
    diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);
  const se = await serviceEmployeeService.getByServicesEmployees(serviceIds, [
    employeeId,
  ]);
  const see = await serviceExtraEmployeeService.getByServiceExtrasEmployees(
    serviceIds,
    [employeeId],
  );
  return se.length + see.length === serviceIds.length;
}

export interface AvailableTimeslotsInputV2 {
  serviceIds: string[];
  date: string;
  studioId: string;
  employeeIds: string[];
  excludeBookingIds?: string[];
}

export interface AvailableTimeslotsResultV2 {
  employeeId: string;
  availableSlots: string[];
  numOfBookings: number;
}

/**
 * Timezone-independent replacement for getAvailableTimeslots + the
 * `/available-timeslots` route logic. Same input and output shape as the old
 * endpoint; slot strings are still "YYYY-MM-DDTHH:mm:00.000Z" holding studio
 * wall-clock time.
 */
export async function getAvailableTimeslotsV2(
  input: AvailableTimeslotsInputV2,
): Promise<AvailableTimeslotsResultV2[]> {
  const { serviceIds, date, studioId, employeeIds } = input;
  const excludeBookingIds = input.excludeBookingIds ?? [];
  const error =
    isArrayEmptyError(employeeIds, "employeeIds") ||
    isArrayEmptyError(serviceIds, "serviceIds") ||
    isArrayError(excludeBookingIds, "excludeBookingIds") ||
    isStringError(date, "date") ||
    isStringError(studioId, "studioId");
  if (error) throw error;
  const day = parseLocalDate(date);

  const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
  if (!(await studioService.studioValid(studioId))) return [];

  const services = await Service.findAll({
    where: { id: { [Op.in]: serviceIds } },
    raw: true,
  });
  const serviceExtras = await ServiceExtra.findAll({
    where: { id: { [Op.in]: serviceIds } },
    raw: true,
  });
  if (services.length + serviceExtras.length === 0)
    throw newError(ErrorEnum.BadRequest);

  const serviceResourceService: ServiceResourceService = diManagerV2.get(
    DiToken.SERVICE_RESOURCE,
  );
  const requiredResources =
    await serviceResourceService.getRequiredResourceByServiceIds(serviceIds);

  const studio = await Studio.findByPk(studioId, { raw: true });
  if (!studio) throw newError(ErrorEnum.NotFound);
  const timezone = studio.timezone || DEFAULT_TIMEZONE;

  const serviceEmployeeService: ServiceEmployeeService = diManagerV2.get(
    DiToken.SERVICE_EMPLOYEE,
  );
  const serviceExtraEmployeeService: ServiceExtraEmployeeService =
    diManagerV2.get(DiToken.SERVICE_EXTRA_EMPLOYEE);

  const bookingTypeIds = (
    await BookingType.findAll({ where: { studioId }, raw: true })
  ).map((e: any) => e.id as string);
  const studioBookings = await loadStudioBookingsForDay(
    bookingTypeIds,
    day,
    excludeBookingIds,
  );
  const now = nowInTimezone(timezone);
  // Resource usage is studio wide, so it is loaded once for all employees
  const resources = await loadResourceContext(
    requiredResources,
    studioBookings,
  );

  const results: AvailableTimeslotsResultV2[] = [];
  for (const employeeId of employeeIds) {
    const se = await serviceEmployeeService.getByServicesEmployees(serviceIds, [
      employeeId,
    ]);
    const see = await serviceExtraEmployeeService.getByServiceExtrasEmployees(
      serviceIds,
      [employeeId],
    );
    // The employee must provide every requested service
    if (se.length + see.length !== serviceIds.length) {
      results.push({ employeeId, availableSlots: [], numOfBookings: 0 });
      continue;
    }
    const seMap: any = {};
    const seeMap: any = {};
    for (const e of se) seMap[e.serviceId] = e;
    for (const e of see) seeMap[e.serviceExtraId] = e;

    const totalDuration =
      services.reduce(
        (sum, s: any) =>
          sum + (seMap[s.id]?.durationInMinutes ?? s.durationInMinutes),
        0,
      ) +
      serviceExtras.reduce(
        (sum, s: any) =>
          sum + (seeMap[s.id]?.durationInMinutes ?? s.durationInMinutes),
        0,
      );

    const employeeBookings = studioBookings.filter(
      (b) => b.employeeId === employeeId,
    );
    const shift = await getEmployeeShift(studioId, employeeId, day);
    if (!shift) {
      results.push({
        employeeId,
        availableSlots: [],
        numOfBookings: employeeBookings.length,
      });
      continue;
    }

    let slots = computeAvailableSlots({
      date: day,
      shiftStart: shift.start,
      shiftEnd: shift.end,
      durationMinutes: totalDuration,
      bookings: toBusyIntervals(employeeBookings),
      now,
    });
    slots = slots.filter((s) =>
      hasEnoughResources(s, totalDuration, resources.required, resources.usage),
    );

    results.push({
      employeeId,
      availableSlots: slots.map(localToApiString),
      numOfBookings: employeeBookings.length,
    });
  }
  return results;
}

export interface CreateBookingInputV2 {
  name: string;
  email: string;
  phone: string;
  notes: string;
  bookingTime: string; // studio wall-clock "YYYY-MM-DD HH:mm"
  customerId: number;
  serviceIds: string[];
  employeeId: string;
  bookingTypeId: string;
  dynamicEmployee: boolean;
  language: string;
  createdBy: string;
  agree_newsletter: boolean;
}

/**
 * Timezone-independent replacement for createBooking. Differences to the old one:
 * - "now" and business hours use the studio's timezone (the old one hardcoded Berlin)
 * - the resource check counts bookings of all the studio's booking types, like the
 *   timeslot endpoint does
 * - the customer is created and the profile updated only after validation passed and
 *   the booking exists; a profile update failure no longer fails the booking
 */
export async function createBookingV2(input: CreateBookingInputV2) {
  try {
    const {
      name,
      email,
      phone,
      notes,
      bookingTime,
      customerId,
      employeeId,
      bookingTypeId,
      dynamicEmployee,
      language,
      createdBy,
      agree_newsletter,
    } = input;
    const error =
      isStringError(name, "name") ||
      isStringError(email, "email") ||
      isStringError(phone, "phone") ||
      isStringError(bookingTime, "bookingTime") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(bookingTypeId, "bookingTypeId") ||
      isArrayError(input.serviceIds, "serviceIds") ||
      isArrayEmptyError(input.serviceIds, "serviceIds");
    if (error) throw error;
    const serviceIds = [...new Set(input.serviceIds)];

    const bookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
    const bookingType = await bookingTypeService.getById(bookingTypeId);
    if (!bookingType) throw newError(ErrorEnum.NotFound);
    if (bookingType.flexibleTime || bookingType.internal)
      throw new Error("Bad bookingType");

    const studioId = bookingType.studioId;
    const studio = await Studio.findByPk(studioId, { raw: true });
    if (!studio) throw newError(ErrorEnum.NotFound);
    const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
    if (!(await studioService.studioValid(studioId)))
      throw new Error("Studio error: Invalid subscription");
    const timezone = studio.timezone || DEFAULT_TIMEZONE;

    let start;
    try {
      start = parseLocalDateTime(bookingTime);
    } catch {
      throw new Error("Bad booking time format");
    }
    const day = start.toPlainDate();

    const shift = await getEmployeeShift(studioId, employeeId, day);
    if (!shift) throw new Error("Outside business hours");

    const employee = await getUserById(employeeId);
    if (!employee) throw newError(ErrorEnum.NotFound);
    if (!(await employeeProvidesServices(serviceIds, employeeId)))
      throw new Error("Employee does not provide the selected services");
    const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
    const seService: ServiceExtraService = diManagerV2.get(
      DiToken.SERVICE_EXTRA,
    );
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
    if (!(totalDuration > 0)) throw new Error("Bad service duration");

    const end = start.add({ minutes: totalDuration });
    const open = day.toPlainDateTime(shift.start);
    const close = day.toPlainDateTime(shift.end);
    if (
      Temporal.PlainDateTime.compare(start, open) < 0 ||
      Temporal.PlainDateTime.compare(end, close) > 0
    )
      throw new Error("Outside business hours");
    if (Temporal.PlainDateTime.compare(start, nowInTimezone(timezone)) < 0)
      throw new Error("Time is in the past");

    // Blacklist check for existing customers (a new customer cannot have tags yet)
    const customerService = diManagerV2.get(DiToken.CUSTOMER);
    const customerProfileService = diManagerV2.get(DiToken.CUSTOMER_PROFILE);
    // The client sends customerId, so it must be a customer of this very studio
    let profileCustomer = null as Customer | null;
    if (customerId) {
      profileCustomer = await Customer.findByPk(customerId);
      if (!profileCustomer || profileCustomer.storeId !== studioId)
        throw newError(ErrorEnum.NotFound);
      const ctMapService = diManagerV2.get(DiToken.CUSTOMER_TAG_MAP);
      const isBlackListed = await ctMapService.customerHasTag(
        customerId,
        studioId,
        CustomerSystemTag.BLACK_LIST,
        CustomerTagType.SYSTEM,
      );
      if (isBlackListed) throw new Error("Common.Error.General");
    }

    const bookingTypeIds = (
      await BookingType.findAll({ where: { studioId }, raw: true })
    ).map((e: any) => e.id as string);
    const serviceResourceService: ServiceResourceService = diManagerV2.get(
      DiToken.SERVICE_RESOURCE,
    );
    const requiredResources =
      await serviceResourceService.getRequiredResourceByServiceIds(serviceIds);

    // Checking the slot and booking it is one atomic step per studio. Without the lock
    // two simultaneous requests both see the slot free and both book it.
    let resolvedCustomerId: number = customerId;
    const bookingId = uuidv4();
    const booking = await withStudioBookingLock(studioId, async () => {
      const studioBookings = await loadStudioBookingsForDay(bookingTypeIds, day);
      const employeeBookings = studioBookings.filter(
        (b) => b.employeeId === employeeId,
      );
      if (hasConflict(start, totalDuration, toBusyIntervals(employeeBookings)))
        throw new Error("Booking time conflicted");

      const resources = await loadResourceContext(
        requiredResources,
        studioBookings,
      );
      if (
        !hasEnoughResources(start, totalDuration, resources.required, resources.usage)
      )
        throw new Error("Maximum resource exceeded");

      /////////////////////////////////
      //////// DONE VALIDATION ////////
      ////// START CREATE BOOKING /////
      /////////////////////////////////
      if (!resolvedCustomerId) {
        const cus = await customerService.createByBooking(
          phone,
          studioId,
          email,
          name,
          null, // todo change null to userid when customer can create their own account
        );
        profileCustomer = cus;
        resolvedCustomerId = cus.get({ plain: true }).id;
      }

      const created = await Booking.create({
        id: bookingId,
        customerId: resolvedCustomerId,
        customerName: name,
        customerEmail: email,
        customerPhone: phone,
        customerNotes: notes,
        bookingTime: localToDbValue(start),
        bookingEndTime: localToDbValue(end),
        bookingDurationInMinutes: totalDuration,
        bookingTotalPrice: totalPrice,
        paymentType: "Vor Ort",
        paymentStatus: BookingPaymentStatus.PENDING,
        employeeId,
        bookingTypeId,
        dynamicEmployee: dynamicEmployee ?? false,
        language: language ?? LANGUAGE.GERMAN,
        createdBy: createdBy ?? (null as any),
        agree_newsletter: agree_newsletter ?? false,
      });

      await Promise.all(
        serviceIds.map((serviceId) =>
          BookingService.create({
            id: uuidv4(),
            bookingId,
            serviceId,
          }),
        ),
      );
      return created;
    });

    // Profile stats are secondary: never fail a booking that already exists
    let profileReady = false;
    try {
      // idempotent; makes sure the profile exists before the event below needs it
      await customerProfileService.createFromNewCustomer(profileCustomer);
      await customerProfileService.addBookingToProfile(
        resolvedCustomerId,
        totalPrice,
        localToDbValue(start),
      );
      await customerProfileService.tryUpdateName(resolvedCustomerId, name);
      profileReady = true;
    } catch (profileError) {
      console.error("createBookingV2: customer profile update failed", profileError);
    }

    // The "created" listeners need the customer's profile; an unhandled failure in them
    // takes the whole process down, so the event is only sent when it exists.
    if (profileReady) {
      const serviceLists = await sService.getByIds(serviceIds);
      const serviceExtraLists = await seService.getByIds(serviceIds);
      const hierachyServiceList = serviceLists.map((s: any) => ({
        ...s,
        serviceExtras: serviceExtraLists.filter((se: any) => se.serviceId === s.id),
      }));
      const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
      eventBusService.emit(EventTypes.Booking.Created, {
        generatedBookingId: bookingId,
        name,
        email,
        phone,
        notes,
        startTime: localToGermanString(start),
        startTimeParse: "DD.MM.YYYY HH:mm", // wall-clock text, formatted by the mails as is
        endTime: localToDbValue(end),
        services: hierachyServiceList,
        totalDuration,
        totalPrice,
        customerId,
        employeeId,
        employee,
        dynamicEmployee,
        studio,
        language,
      });
    }

    // Save phone number to the user account if not existed
    if (createdBy) {
      const userService = diManager.get(DiToken.USER);
      await userService.updatePhoneNumber(createdBy, phone, false);
    }
    return booking;
  } catch (err: any) {
    if (err instanceof BookingV2Error) throw err; // keeps its status (e.g. 503 busy)
    throw new Error(err);
  }
}
