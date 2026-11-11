import { Temporal } from "@js-temporal/polyfill";
import { OptimisticLockError } from "sequelize";
import {
  isBooleanError,
  isStringError,
} from "../../../helper/endpoint_validator.js";
import { hasConflict, hasEnoughResources } from "../../../helper/slot_calculator.js";
import {
  dbValueToLocal,
  localToDbString,
  localToDbValue,
  nowInTimezone,
  parseBookingTimeInput,
  parseLocalDateTime,
} from "../../../helper/studio_time.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { getUserById } from "../../../modules/user/user_service.js";
import { BookingType } from "../booking-type/booking-type.model.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { EventTypes } from "../events/event-types.js";
import type { EventBusService } from "../events/event-bus.service.js";
import type { ServiceResourceService } from "../resource/service-resource/service-resource.service.js";
import type { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import type { ServiceService } from "../service/service/service_service.js";
import type { StudioEmployeeService } from "../studio/studio-employee/studio-employee.service.js";
import type { StudioService } from "../studio/studio_service.js";
import { BookingService } from "./booking-service/booking_service_model.js";
import { Booking, BookingStatus } from "./booking_model.js";
import {
  BookingV2Error,
  DEFAULT_TIMEZONE,
  employeeProvidesServices,
  getEmployeeShift,
  loadResourceContext,
  loadStudioBookingsForDay,
  publicUser,
  toBusyIntervals,
  withStudioBookingLock,
} from "./booking_v2.service.js";

const BAD_REQUEST = 400;
const CONFLICT = 409;

function toError(value: Error | null) {
  return value ? new BookingV2Error(value.message, BAD_REQUEST) : null;
}

async function loadBookingInStudio(bookingId: string, studioId?: string) {
  const booking = await Booking.findByPk(bookingId);
  if (!booking) throw new BookingV2Error(ErrorEnum.NotFound);
  const bookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
  const studio = await bookingTypeService.getStudioByBookingType(
    booking.bookingTypeId,
  );
  // A manager may only touch bookings of the studio the permission was checked for
  if (!studio || (studioId && studio.id !== studioId))
    throw new BookingV2Error(ErrorEnum.NotFound);
  return { booking, studio };
}

async function saveWithVersionCheck(booking: Booking) {
  try {
    return await booking.save();
  } catch (err) {
    if (err instanceof OptimisticLockError)
      throw new BookingV2Error(
        "Booking was changed in the meantime, please try again",
        CONFLICT,
      );
    throw err;
  }
}

export interface RescheduleBookingInputV2 {
  bookingTime?: string | undefined; // studio wall-clock "YYYY-MM-DD HH:mm"
  employeeId?: string | undefined; // defaults to the booking's current employee
}

/**
 * Timezone-independent replacement for POST /booking-edit/:id (customer reschedule).
 *
 * Applies the same rules as booking creation: inside the employee's working hours,
 * not in the past, no overlap with any of the employee's bookings (including internal
 * multi-day ones such as vacation) and enough resources. Differences to the old one:
 * - cancelled, internal and flexible-time bookings cannot be rescheduled
 * - the employee must provide every booked service
 * - resources and the studio subscription are checked
 * - the update is a versioned save instead of a raw UPDATE
 */
export async function rescheduleBookingV2(
  bookingId: string,
  input: RescheduleBookingInputV2,
) {
  const { booking, studio } = await loadBookingInStudio(bookingId);
  const { bookingTime } = input;
  if (!bookingTime) throw new BookingV2Error("bookingTime required", BAD_REQUEST);

  let start: Temporal.PlainDateTime;
  try {
    start = parseLocalDateTime(bookingTime);
  } catch {
    throw new BookingV2Error("Bad booking time", BAD_REQUEST);
  }

  if (booking.status !== BookingStatus.OPEN)
    throw new BookingV2Error("Booking is cancelled", BAD_REQUEST);
  const oldEmployeeId = booking.employeeId;
  if (!oldEmployeeId)
    throw new BookingV2Error("Can't find team member", BAD_REQUEST);
  const employeeId = input.employeeId ?? oldEmployeeId;

  const bookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
  const bookingType = await bookingTypeService.getById(booking.bookingTypeId);
  if (bookingType.flexibleTime || bookingType.internal)
    throw new BookingV2Error("Bad bookingType", BAD_REQUEST);

  const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
  if (!(await studioService.studioValid(studio.id)))
    throw new BookingV2Error("Studio error: Invalid subscription");
  const timezone = studio.timezone || DEFAULT_TIMEZONE;

  if (Temporal.PlainDateTime.compare(start, nowInTimezone(timezone)) < 0)
    throw new BookingV2Error("Time is in the past", BAD_REQUEST);

  const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
    DiToken.STUDIO_EMPLOYEE,
  );
  if (!(await studioEmployeeService.isEmployeeInStudio(employeeId, studio.id)))
    throw new BookingV2Error("Team member not found");

  const day = start.toPlainDate();
  const shift = await getEmployeeShift(studio.id, employeeId, day);
  if (!shift) throw new BookingV2Error("Outside business hours", BAD_REQUEST);

  const serviceIds = [
    ...new Set(
      (
        await BookingService.findAll({ where: { bookingId }, raw: true })
      ).map((e) => e.serviceId),
    ),
  ];
  if (!serviceIds.length)
    throw new BookingV2Error("Booking has no services", BAD_REQUEST);
  if (!(await employeeProvidesServices(serviceIds, employeeId)))
    throw new BookingV2Error(
      "Employee does not provide the selected services",
      BAD_REQUEST,
    );

  const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
  const seService: ServiceExtraService = diManagerV2.get(DiToken.SERVICE_EXTRA);
  const servicesData = await sService.getTotalPriceAndDurationByEmployeeId(
    serviceIds,
    employeeId,
  );
  const serviceExtrasData = await seService.getTotalPriceAndDurationByEmployeeId(
    serviceIds,
    employeeId,
  );
  const totalPrice = servicesData.totalPrice + serviceExtrasData.totalPrice;
  const totalDuration =
    servicesData.totalDuration + serviceExtrasData.totalDuration;
  if (!(totalDuration > 0))
    throw new BookingV2Error("Bad service duration", BAD_REQUEST);

  const end = start.add({ minutes: totalDuration });
  const open = day.toPlainDateTime(shift.start);
  const close = day.toPlainDateTime(shift.end);
  if (
    Temporal.PlainDateTime.compare(start, open) < 0 ||
    Temporal.PlainDateTime.compare(end, close) > 0
  )
    throw new BookingV2Error("Outside business hours", BAD_REQUEST);

  // The booking itself must not block its new time
  const bookingTypeIds = (
    await BookingType.findAll({ where: { studioId: studio.id }, raw: true })
  ).map((e: any) => e.id as string);
  const serviceResourceService: ServiceResourceService = diManagerV2.get(
    DiToken.SERVICE_RESOURCE,
  );
  const requiredResources =
    await serviceResourceService.getRequiredResourceByServiceIds(serviceIds);
  const oldTimeStr = localToDbString(dbValueToLocal(booking.bookingTime));

  // Checking the new slot and saving it is one atomic step per studio (see
  // withStudioBookingLock); the version check on save guards this booking itself.
  await withStudioBookingLock(studio.id, async () => {
    const studioBookings = await loadStudioBookingsForDay(bookingTypeIds, day, [
      booking.id,
    ]);
    const employeeBookings = studioBookings.filter(
      (b) => b.employeeId === employeeId,
    );
    if (hasConflict(start, totalDuration, toBusyIntervals(employeeBookings)))
      throw new BookingV2Error("Time slot not available");

    const resources = await loadResourceContext(
      requiredResources,
      studioBookings,
    );
    if (
      !hasEnoughResources(start, totalDuration, resources.required, resources.usage)
    )
      throw new BookingV2Error("Time slot not available");

    booking.bookingTime = localToDbValue(start);
    booking.bookingEndTime = localToDbValue(end);
    booking.employeeId = employeeId;
    booking.bookingTotalPrice = totalPrice;
    booking.bookingDurationInMinutes = totalDuration;
    await saveWithVersionCheck(booking);
  });

  // Emails read the new time from the DB, so the save must have finished
  const employee = await getUserById(employeeId);
  const eventBusService: EventBusService = diManagerV2.get(
    SERVICE_TOKEN.EVENT_BUS,
  );
  eventBusService.emit(EventTypes.Booking.Rescheduled, {
    booking: {
      ...booking.get({ plain: true }),
      totalPrice,
      employee: publicUser(employee ?? {}),
      studio: studio.get({ plain: true }),
    },
    oldTimeStr,
    newTimeStr: localToDbString(start),
    oldEmployeeId,
    newEmployeeId: employeeId,
  });
  return booking;
}

export interface BookingEditAdminInputV2 {
  id: string;
  studioId: string;
  bookingTime: string; // "dd.mm.yyyy HH:mm" (admin UI) or "YYYY-MM-DD HH:mm", studio wall-clock
  sendNotification: boolean;
  employeeId?: string | undefined;
  customerNotes?: string | undefined;
  bookingDurationInMinutes?: number | undefined; // accepted for old clients, ignored
}

/**
 * Timezone-independent replacement for bookingEditAdmin (manager moves a booking).
 *
 * Managers may deliberately override working hours, conflicts and resources, so those
 * are not enforced, as before. Differences to the old one:
 * - the booking must belong to the studio the permission was checked for
 * - a new employee must belong to that studio
 * - the notes are only changed when customerNotes is sent (they used to be wiped)
 * - cancelled bookings cannot be moved
 * - the reschedule email gets the real previous employee (it used the new one twice)
 * - the update is a versioned save
 * - bookingDurationInMinutes is no longer required: only the start can be edited, the
 *   end is always start + the stored duration
 */
export async function bookingEditAdminV2(input: BookingEditAdminInputV2) {
  const error =
    toError(isStringError(input.bookingTime, "bookingTime")) ||
    toError(isBooleanError(input.sendNotification, "sendNotification"));
  if (error) throw error;

  let start: Temporal.PlainDateTime;
  try {
    start = parseBookingTimeInput(input.bookingTime);
  } catch {
    throw new BookingV2Error("Bad booking time", BAD_REQUEST);
  }

  const { booking, studio } = await loadBookingInStudio(
    input.id,
    input.studioId,
  );
  if (booking.status !== BookingStatus.OPEN)
    throw new BookingV2Error("Booking is cancelled", BAD_REQUEST);

  const oldEmployeeId = booking.employeeId;
  const newEmployeeId = input.employeeId ?? oldEmployeeId;
  if (input.employeeId) {
    const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
      DiToken.STUDIO_EMPLOYEE,
    );
    if (
      !(await studioEmployeeService.isEmployeeInStudio(
        input.employeeId,
        studio.id,
      ))
    )
      throw new BookingV2Error(ErrorEnum.NotFound);
  }

  const oldTimeStr = localToDbString(dbValueToLocal(booking.bookingTime));
  const end = start.add({ minutes: booking.bookingDurationInMinutes });
  booking.bookingTime = localToDbValue(start);
  booking.bookingEndTime = localToDbValue(end);
  if (input.customerNotes !== undefined) booking.customerNotes = input.customerNotes;
  if (input.employeeId) booking.employeeId = input.employeeId;
  const updated = await saveWithVersionCheck(booking);

  if (input.sendNotification) {
    const employee = await getUserById(newEmployeeId);
    const eventBusService: EventBusService = diManagerV2.get(
      SERVICE_TOKEN.EVENT_BUS,
    );
    eventBusService.emit(EventTypes.Booking.Rescheduled, {
      booking: {
        ...booking.get({ plain: true }),
        totalPrice: booking.bookingTotalPrice,
        employee: publicUser(employee ?? {}),
        studio: studio.get({ plain: true }),
      },
      oldTimeStr,
      newTimeStr: localToDbString(start),
      oldEmployeeId,
      newEmployeeId,
    });
  }
  return updated;
}

/** Notes only: needs just the note permission, so it never touches time or employee. */
export async function bookingNoteEditAdminV2(input: {
  id: string;
  studioId: string;
  customerNotes?: string | undefined;
}) {
  // An empty note is valid (it clears the note); only a non string is an error
  if (typeof input.customerNotes !== "string")
    throw new BookingV2Error("customerNotes not a string", BAD_REQUEST);
  const { booking } = await loadBookingInStudio(input.id, input.studioId);
  booking.customerNotes = input.customerNotes;
  return await saveWithVersionCheck(booking);
}

export interface ChangeBookingEmployeeInputV2 {
  bookingId: string;
  studioId: string;
  employeeId: string; // the new employee
  sendNotification?: boolean | undefined;
}

/**
 * Replacement for BookingManagementService.changeEmployee (manager hands a booking to
 * another team member). Same payload for the "employee changed" emails. Differences:
 * - the booking must belong to the studio the permission was checked for (it used to
 *   accept any booking id, so a manager of one studio could change another studio's)
 * - cancelled bookings cannot be changed
 * - choosing the current employee changes nothing and sends nothing
 * - a booking without a previous employee no longer fails; it is assigned silently
 * - the update is a versioned save
 * Managers may still override availability, so time, services and resources of the new
 * employee are not checked, as before.
 */
export async function changeBookingEmployeeV2(
  input: ChangeBookingEmployeeInputV2,
) {
  const { booking, studio } = await loadBookingInStudio(
    input.bookingId,
    input.studioId,
  );
  if (booking.status !== BookingStatus.OPEN)
    throw new BookingV2Error("Booking is cancelled", BAD_REQUEST);

  const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
    DiToken.STUDIO_EMPLOYEE,
  );
  const newRelationship = await studioEmployeeService.getByStudioEmployee(
    studio.id,
    input.employeeId,
  );
  const employee = newRelationship ? await getUserById(input.employeeId) : null;
  if (!newRelationship || !employee)
    throw new BookingV2Error(ErrorEnum.NotFound);

  const oldEmployeeId = booking.employeeId;
  if (oldEmployeeId === input.employeeId) return booking;

  const oldRelationship = oldEmployeeId
    ? await studioEmployeeService.getByStudioEmployee(studio.id, oldEmployeeId)
    : null;
  const oldEmployee = oldEmployeeId ? await getUserById(oldEmployeeId) : null;
  const oldEmployeeName = oldRelationship?.alias || oldEmployee?.name || null;
  const newEmployeeName = newRelationship.alias || employee.name || null;

  booking.employeeId = input.employeeId;
  await saveWithVersionCheck(booking);

  // The emails need a previous employee to say who it changed from
  if (input.sendNotification === true && oldEmployeeId) {
    const eventBusService: EventBusService = diManagerV2.get(
      SERVICE_TOKEN.EVENT_BUS,
    );
    eventBusService.emit(EventTypes.Booking.EmployeeChanged, {
      ...booking.get({ plain: true }),
      studio: studio.get({ plain: true }),
      oldEmployeeName: oldEmployeeName ?? "Unknown",
      newEmployeeName: newEmployeeName ?? "Unknown",
      oldEmployeeId,
      newEmployeeId: input.employeeId,
    });
  }
  return booking;
}
