import { Temporal } from "@js-temporal/polyfill";
import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import {
  isArrayError,
  isStringError,
} from "../../../helper/endpoint_validator.js";
import {
  isStorableDateTime,
  localToDbValue,
  localToGermanString,
  parseBookingTimeInput,
} from "../../../helper/studio_time.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { getUserById } from "../../../modules/user/user_service.js";
import { LANGUAGE } from "../../enums/language.enum.js";
import { BookingTypeService } from "../booking-type/booking-type.service.js";
import { Customer } from "../customers/customer/customer.model.js";
import { ErrorEnum } from "../errors/error.enum.js";
import { EventTypes } from "../events/event-types.js";
import type { EventBusService } from "../events/event-bus.service.js";
import { ServiceCatalog } from "../service/service-catalog/service_catalog_model.js";
import { ServiceExtra } from "../service/service-extra/service_extra_model.js";
import { ServiceGroup } from "../service/service-group/service_group_model.js";
import { Service } from "../service/service/service_model.js";
import type { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import type { ServiceService } from "../service/service/service_service.js";
import type { StudioEmployeeService } from "../studio/studio-employee/studio-employee.service.js";
import type { StudioService } from "../studio/studio_service.js";
import type { BookingServiceService } from "./booking-service/booking_service_service.js";
import {
  Booking,
  BookingPaymentStatus,
  type BookingCreationAttributes,
} from "./booking_model.js";
import { BookingV2Error, publicUser } from "./booking_v2.service.js";

const BAD_REQUEST = 400;

/**
 * "customer": appointment with customer and services, needs a default booking type
 *             (permission BOOKING_CREATE).
 * "other":    internal booking such as block or vacation, needs a non-default booking
 *             type (permission BOOKING_CREATE_OTHER).
 */
export type ManagerBookingKind = "customer" | "other";

export interface ManagerCreateBookingInputV2 {
  studioId: string;
  kind: ManagerBookingKind;
  bookingTypeId: string;
  bookingTime: string; // "dd.mm.yyyy HH:mm" (admin UI) or "YYYY-MM-DD HH:mm", studio wall-clock
  bookingEndTime?: string | undefined; // required for flexible and internal types
  employeeId: string;
  serviceIds?: string[] | undefined;
  customerId?: number | null | undefined;
  name?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  notes?: string | undefined;
  language?: string | undefined;
  sendEmail?: boolean | undefined;
  createdBy?: string | undefined;
}

// Services and extras must exist and belong to the studio: service -> group -> catalog.
async function servicesBelongToStudio(serviceIds: string[], studioId: string) {
  const services = await Service.findAll({
    where: { id: { [Op.in]: serviceIds } },
    raw: true,
  });
  const extras = await ServiceExtra.findAll({
    where: { id: { [Op.in]: serviceIds } },
    raw: true,
  });
  if (services.length + extras.length !== serviceIds.length) return false;

  const parentIds = extras
    .map((e) => e.serviceId)
    .filter((id) => !services.some((s) => s.id === id));
  const parents = parentIds.length
    ? await Service.findAll({ where: { id: { [Op.in]: parentIds } }, raw: true })
    : [];
  const groupIds = [...new Set([...services, ...parents].map((s) => s.serviceGroupId))];
  if (parents.length !== parentIds.length) return false;

  const groups = await ServiceGroup.findAll({
    where: { id: { [Op.in]: groupIds } },
    raw: true,
  });
  if (groups.length !== groupIds.length) return false;
  const catalogIds = [...new Set(groups.map((g) => g.serviceCatalogId))];
  const catalogs = await ServiceCatalog.findAll({
    where: { id: { [Op.in]: catalogIds } },
    raw: true,
  });
  return (
    catalogs.length === catalogIds.length &&
    catalogs.every((c) => c.studioId === studioId)
  );
}

/**
 * Timezone-independent replacement for `create` (manager adds a booking, block or
 * vacation). Salon staff may overlap anything, so there is no conflict, shift, past or
 * resource check, as before. Differences to the old one:
 * - the booking type, employee, customer and services must belong to the studio in the
 *   URL (the old one took the studio from the booking type in the body)
 * - customers are looked up per studio (the old one searched by phone in all studios and
 *   could attach another salon's customer)
 * - the booking type must match the permission used: default types for "customer",
 *   other types for "other"
 * - the stored duration always equals end - start; the language is stored
 * - customer statistics are updated after the booking exists and cannot fail it
 */
export async function createBookingByManagerV2(
  input: ManagerCreateBookingInputV2,
) {
  const { studioId, kind, bookingTypeId, employeeId } = input;
  const serviceIds = [...new Set(input.serviceIds ?? [])];

  const bookingTypeService: BookingTypeService = diManagerV2.get(
    DiToken.BOOKING_TYPE,
  );
  const bookingType = await bookingTypeService.getById(bookingTypeId ?? "");
  // A type of another studio looks exactly like a missing one
  if (!bookingType || bookingType.studioId !== studioId)
    throw new BookingV2Error(ErrorEnum.NotFound);
  if ((kind === "customer") !== Boolean(bookingType.default))
    throw new BookingV2Error("Bad bookingType", BAD_REQUEST);

  const needsEndTime = bookingType.flexibleTime || bookingType.internal;
  const invalid =
    isStringError(input.bookingTime, "bookingTime") ||
    isStringError(employeeId, "employeeId") ||
    isStringError(bookingTypeId, "bookingTypeId") ||
    (input.serviceIds !== undefined && isArrayError(input.serviceIds, "serviceIds")) ||
    (needsEndTime && isStringError(input.bookingEndTime, "bookingEndTime")) ||
    (!needsEndTime && !serviceIds.length ? new Error("serviceIds is empty") : null);
  if (invalid) throw new BookingV2Error(invalid.message, BAD_REQUEST);
  // The "created" event updates the customer's profile and fails without a customer
  if (input.sendEmail && !input.customerId && !input.phone)
    throw new BookingV2Error("phone is required to send an email", BAD_REQUEST);

  let start: Temporal.PlainDateTime;
  try {
    start = parseBookingTimeInput(input.bookingTime);
  } catch {
    throw new BookingV2Error("Bad booking time", BAD_REQUEST);
  }
  let explicitEnd: Temporal.PlainDateTime | null = null;
  if (input.bookingEndTime) {
    try {
      explicitEnd = parseBookingTimeInput(input.bookingEndTime);
    } catch {
      throw new BookingV2Error("Bad booking end time", BAD_REQUEST);
    }
  }

  const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
  const studio = await studioService.getById(studioId);
  if (!studio) throw new BookingV2Error(ErrorEnum.NotFound);
  if (!(await studioService.studioValid(studioId)))
    throw new BookingV2Error("Studio error: Invalid subscription");

  const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
    DiToken.STUDIO_EMPLOYEE,
  );
  const employee = (await studioEmployeeService.isEmployeeInStudio(
    employeeId,
    studioId,
  ))
    ? await getUserById(employeeId)
    : null;
  if (!employee) throw new BookingV2Error(ErrorEnum.NotFound);

  if (serviceIds.length && !(await servicesBelongToStudio(serviceIds, studioId)))
    throw new BookingV2Error("Unknown service", BAD_REQUEST);

  let customer: Customer | null = null;
  if (input.customerId) {
    customer = await Customer.findByPk(input.customerId);
    if (!customer || customer.storeId !== studioId)
      throw new BookingV2Error(ErrorEnum.NotFound);
  }

  let totalPrice = 0;
  let servicesDuration = 0;
  const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
  const seService: ServiceExtraService = diManagerV2.get(DiToken.SERVICE_EXTRA);
  if (serviceIds.length) {
    const services = await sService.getTotalPriceAndDurationByEmployeeId(
      serviceIds,
      employeeId,
    );
    const extras = await seService.getTotalPriceAndDurationByEmployeeId(
      serviceIds,
      employeeId,
    );
    totalPrice = services.totalPrice + extras.totalPrice;
    servicesDuration = services.totalDuration + extras.totalDuration;
  }

  // An explicit end wins; otherwise the services decide how long it takes
  const end = explicitEnd ?? start.add({ minutes: servicesDuration });
  if (Temporal.PlainDateTime.compare(end, start) <= 0)
    throw new BookingV2Error(
      "Booking end time must be larger than booking time",
      BAD_REQUEST,
    );
  if (!isStorableDateTime(start) || !isStorableDateTime(end))
    throw new BookingV2Error("Booking time out of range", BAD_REQUEST);
  if (!bookingType.multi_days && !start.toPlainDate().equals(end.toPlainDate()))
    throw new BookingV2Error(
      "Booking duration must not span multiple days",
      BAD_REQUEST,
    );
  const durationInMinutes = Math.round(
    start.until(end, { largestUnit: "minutes" }).total({ unit: "minutes" }),
  );

  /////////////////////////////////
  //////// DONE VALIDATION ////////
  /////////////////////////////////
  if (!customer && input.phone) {
    const customerService = diManagerV2.get(DiToken.CUSTOMER);
    customer = await customerService.createByBooking(
      input.phone,
      studioId,
      input.email ?? "",
      input.name ?? "",
      null,
    );
  }

  const bookingId = uuidv4();
  const attributes: BookingCreationAttributes = {
    id: bookingId,
    bookingTime: localToDbValue(start),
    bookingEndTime: localToDbValue(end),
    bookingDurationInMinutes: durationInMinutes,
    bookingTotalPrice: totalPrice,
    paymentType: "Vor Ort",
    paymentStatus: BookingPaymentStatus.PENDING,
    employeeId,
    bookingTypeId,
    dynamicEmployee: false,
    agree_newsletter: false,
    language: input.language ?? LANGUAGE.GERMAN,
  };
  if (customer) attributes.customerId = customer.id;
  if (input.name !== undefined) attributes.customerName = input.name;
  if (input.email !== undefined) attributes.customerEmail = input.email;
  if (input.phone !== undefined) attributes.customerPhone = input.phone;
  if (input.notes !== undefined) attributes.customerNotes = input.notes;
  if (input.createdBy) attributes.createdBy = input.createdBy;
  const booking = await Booking.create(attributes);

  if (serviceIds.length) {
    const bookingServiceService: BookingServiceService = diManagerV2.get(
      DiToken.BOOKING_SERVICE_SERVICE,
    );
    await bookingServiceService.insertBookingService(bookingId, serviceIds);
  }

  // Statistics are secondary: never fail a booking that already exists
  let profileReady = false;
  if (customer) {
    try {
      const customerProfileService = diManagerV2.get(DiToken.CUSTOMER_PROFILE);
      await customerProfileService.createFromNewCustomer(customer);
      await customerProfileService.addBookingToProfile(
        customer.id,
        totalPrice,
        localToDbValue(start),
      );
      profileReady = true;
    } catch (profileError) {
      console.error("createBookingByManagerV2: profile update failed", profileError);
    }
  }

  // The "created" listeners need the customer and its profile; an unhandled failure in
  // them takes the whole process down, so the event is only sent when both exist.
  if (input.sendEmail && customer && profileReady) {
    const serviceLists = serviceIds.length ? await sService.getByIds(serviceIds) : [];
    const serviceExtraLists = serviceIds.length ? await seService.getByIds(serviceIds) : [];
    const eventBusService: EventBusService = diManagerV2.get(
      SERVICE_TOKEN.EVENT_BUS,
    );
    eventBusService.emit(EventTypes.Booking.Created, {
      generatedBookingId: bookingId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      notes: input.notes,
      startTime: localToGermanString(start),
      startTimeParse: "DD.MM.YYYY HH:mm",
      endTime: localToDbValue(end),
      totalDuration: durationInMinutes,
      totalPrice,
      customerId: customer?.id,
      employeeId,
      employee: publicUser(employee),
      dynamicEmployee: false,
      studio: studio.get({ plain: true }),
      services: serviceLists.map((s: any) => ({
        ...s,
        serviceExtras: serviceExtraLists.filter((se: any) => se.serviceId === s.id),
      })),
      language: input.language ?? LANGUAGE.GERMAN,
    });
  }
  return booking;
}
