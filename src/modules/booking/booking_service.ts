import { Temporal } from "@js-temporal/polyfill";
import { Op } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { pool } from "../../../db/db.js";
import { User } from "../../../db/model_registry.js";
import {
  convertTZ,
  date2DBString,
  DBString2Date,
  germanString2Date,
  getISOWeekDate,
} from "../../../helper/date_helper.js";
import {
  isArrayEmptyError,
  isArrayError,
  isBooleanError,
  isPositiveNumberError,
  isStringError,
} from "../../../helper/endpoint_validator.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { getUserById } from "../../../modules/user/user_service.js";
import { LANGUAGE } from "../../enums/language.enum.js";
import { BookingType } from "../booking-type/booking-type.model.js";
import {
  CustomerSystemTag,
  CustomerTagType,
} from "../customers/customer-tag/customer-tag.model.js";
import { Customer } from "../customers/customer/customer.model.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { EventTypes } from "../events/event-types.js";
import { Studio } from "../studio/studio_model.js";
import { BookingService } from "./booking-service/booking_service_model.js";
import { BookingServiceService } from "./booking-service/booking_service_service.js";
import {
  Booking,
  BookingPaymentStatus,
  BookingStatus,
} from "./booking_model.js";
import { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import { ServiceService } from "../service/service/service_service.js";
import { StudioEmployeeWorkingTimeService } from "../studio-employee-working-time/studio-employee-working-time.service.js";
import { StudioEmployeeService } from "../studio/studio-employee/studio-employee.service.js";
import { BookingTypeService } from "../booking-type/booking-type.service.js";
import { ServiceResourceService } from "../resource/service-resource/service-resource.service.js";
import { StudioService } from "../studio/studio_service.js";
import { CustomerProfileService } from "../customers/customer-profile/customer-profile.service.js";
import { CustomerService } from "../customers/customer/customer.service.js";
import { StudioSettingsService } from "../studio-settings/studio-settings.service.js";

export class BookingManagementService {
  async getById(id: string) {
    try {
      const booking = await Booking.findByPk(id, { raw: true });
      return booking ?? null;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByCustomerId(
    actorId: string,
    customerId: string,
    pageIndex: number,
    pageSize: number,
    status: string,
    deep: boolean,
  ) {
    try {
      const cus = await Customer.findByPk(customerId, { raw: true });
      if (!cus) throw newError(ErrorEnum.NotFound);

      let { count, rows } = await Booking.findAndCountAll({
        where: {
          customerId,
          status,
        },
        limit: pageSize,
        offset: (pageIndex - 1) * pageSize,
        order: [["createdAt", "DESC"]],
        raw: true,
      });
      const totalItems = count;
      const totalPages = Math.ceil(totalItems / pageSize);

      let rowsDTO: any = rows;
      // deep
      if (deep) {
        const bookingServiceService: BookingServiceService = diManagerV2.get(
          DiToken.BOOKING_SERVICE_SERVICE,
        );
        // get services
        const serviceCatalogs = await Promise.all(
          rows.map((b) => bookingServiceService.getByBookingId(b.id, deep)),
        );

        // get employees
        const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
          DiToken.STUDIO_EMPLOYEE,
        );
        const employees = (
          await Promise.all(
            rows.map((b) =>
              studioEmployeeService.getByStudioEmployee(
                cus.storeId,
                b.employeeId,
              ),
            ),
          )
        )
          .filter((e) => e !== null)
          .map((e) => e?.get({ plain: true }));
        let users = await Promise.all(
          rows.map((b) => (User as any).findByPk(b.employeeId, { raw: true })),
        );
        users = users.map((u) => ({
          ...u,
          relationship: employees.find((e) => e.employeeId === u.id),
        }));

        // get studio (TODO)

        // aggregate data
        rowsDTO = rows.map((r) => {
          const scArr = serviceCatalogs.find((sca) =>
            sca.some((a: any) => a.bookingId === r.id),
          );
          return {
            ...r,
            serviceCatalogs: scArr,
            employee: users.find((u) => u.id === r.employeeId),
          };
        });
      }
      return {
        data: rowsDTO,
        meta: {
          totalItems,
          totalPages,
          currentPage: pageIndex,
          pageSize,
        },
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async changeEmployee(
    bookingId: string,
    employeeId: string,
    actor: any,
    sendNotification: boolean,
  ) {
    try {
      const booking = await Booking.findByPk(bookingId);
      if (!booking) throw newError(ErrorEnum.NotFound);

      const bookingTypeService: BookingTypeService = diManagerV2.get(
        DiToken.BOOKING_TYPE,
      );
      const studio = await bookingTypeService.getStudioByBookingType(
        booking.bookingTypeId,
      );

      if (!studio) throw newError(ErrorEnum.NotFound);

      const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
        DiToken.STUDIO_EMPLOYEE,
      );
      const newEmployeeRelationship =
        await studioEmployeeService.getByStudioEmployee(studio.id, employeeId);
      if (!newEmployeeRelationship) throw newError(ErrorEnum.NotFound);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const oldEmployee = await userService.getUserById(booking.employeeId);
      const employee = await userService.getUserById(employeeId);
      if (!employee) throw newError(ErrorEnum.NotFound);

      const oldEmployeeRelationship =
        await studioEmployeeService.getByStudioEmployee(
          studio.id,
          oldEmployee.id,
        );

      let oldEmployeeName = oldEmployeeRelationship?.alias ?? null;
      if (!oldEmployeeName) oldEmployeeName = oldEmployee?.name ?? null;

      let newEmployeeName = newEmployeeRelationship?.alias ?? null;
      if (!newEmployeeName) newEmployeeName = employee?.name ?? null;

      booking.employeeId = employeeId;
      await booking.save();
      if (sendNotification === true) {
        let bookingEmailObj: any = booking.get({ plain: true });
        bookingEmailObj = {
          ...bookingEmailObj,
          studio: { ...studio.get({ plain: true }) },
          oldEmployeeName: oldEmployeeName ?? "Unknown",
          newEmployeeName: newEmployeeName ?? "Unknown",
          oldEmployeeId: oldEmployee.id,
          newEmployeeId: employeeId,
        };
        const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
        eventBusService.emit(
          EventTypes.Booking.EmployeeChanged,
          bookingEmailObj,
        );
      }

      return booking;
    } catch (err: any) {
      throw new Error(err);
    }
  }
}

// ADMIN
export async function create(input: {
  name: string;
  email: string;
  phone: string;
  notes: string;
  bookingTime: string;
  bookingEndTime?: string;
  customerId: number;
  serviceIds: string[];
  employeeId: string;
  bookingTypeId: string;
  sendEmail: boolean;
  createdBy: string;
  language: string;
}) {
  try {
    let {
      name,
      email,
      phone,
      notes,
      bookingTime,
      bookingEndTime,
      customerId,
      serviceIds,
      employeeId,
      bookingTypeId,
      sendEmail,
      createdBy,
      language,
    } = input;
    const bookingTypeService: BookingTypeService = diManagerV2.get(
      DiToken.BOOKING_TYPE,
    );
    const bookingType = await bookingTypeService.getById(bookingTypeId);
    if (!bookingType) throw newError(ErrorEnum.NotFound);

    const flexibleTime = bookingType?.flexibleTime;
    const internal = bookingType?.internal;
    const multiDays = bookingType?.multi_days;

    // Pre validate input
    let error =
      isStringError(bookingTime, "bookingTime") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(bookingTypeId, "bookingTypeId");
    if (!error) {
      if (flexibleTime) error = isStringError(bookingEndTime, "bookingEndTime");
      else error = isArrayError(serviceIds, "serviceIds");

      if (internal) error = isStringError(bookingEndTime, "bookingEndTime");
    }
    if (error) throw error;

    // Validate employee
    const employee = await getUserById(employeeId);
    if (!employee) throw newError(ErrorEnum.NotFound);

    // Get totalPrice & totalDuration
    const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
    const seService: ServiceExtraService = diManagerV2.get(
      DiToken.SERVICE_EXTRA,
    );
    const serviceData = await sService.getTotalPriceAndDurationByEmployeeId(
      serviceIds,
      employeeId,
    );
    const serviceExtrasData =
      await seService.getTotalPriceAndDurationByEmployeeId(
        serviceIds,
        employeeId,
      );
    const totalPrice = serviceData.totalPrice + serviceExtrasData.totalPrice;
    const totalDuration =
      serviceData.totalDuration + serviceExtrasData.totalDuration;

    if (flexibleTime && !bookingEndTime)
      throw new Error(
        "Booking end time must be provided for this booking type",
      );

    // Get startTime and endTime
    const startTime = germanString2Date(bookingTime);
    let endTime = null;
    if (bookingEndTime) {
      endTime = germanString2Date(bookingEndTime); // set endtime as manual provided time
    } else {
      // set endTime based on services duration
      endTime = germanString2Date(bookingTime);
      endTime.setMinutes(startTime.getMinutes() + totalDuration);
    }

    // Validate that endTime is larger than startTime
    if (endTime <= startTime)
      throw new Error("Booking end time must be larger than booking time");

    const spansDifferentDays = (a: Date, b: Date) => {
      return (
        a.getFullYear() !== b.getFullYear() ||
        a.getMonth() !== b.getMonth() ||
        a.getUTCDate() !== b.getUTCDate()
      );
    };

    // Validate booking type
    if (!multiDays && spansDifferentDays(startTime, endTime))
      throw new Error("Booking duration must not span multiple days");

    // Recalculate totalDuration if serviceIds is empty but endTime is provided
    let finalTotalDuration = totalDuration;
    if ((!serviceIds || serviceIds.length === 0) && bookingEndTime) {
      const timeDifferenceMs = endTime.getTime() - startTime.getTime();
      finalTotalDuration = Math.round(timeDifferenceMs / (1000 * 60)); // Convert to minutes
    }
    const generatedBookingId = uuidv4();

    // Get studio
    const studio =
      await bookingTypeService.getStudioByBookingType(bookingTypeId);
    if (!studio) throw newError(ErrorEnum.NotFound);

    const studioService: StudioService = diManagerV2.get(DiToken.STUDIO);
    const validStudio = await studioService.studioValid(studio.id);
    if (!validStudio) throw new Error("Studio error: Invalid subscription");

    // Create/fetch customer
    const customerService: CustomerService = diManagerV2.get(DiToken.CUSTOMER);
    const customerProfileService: CustomerProfileService = diManagerV2.get(
      DiToken.CUSTOMER_PROFILE,
    );
    let cus;
    if (!customerId) {
      // if phone is provided
      if (phone) {
        // search if customer with phone existed then use it
        cus = await customerService.searchByPhone(phone);

        // otherwise create a new customer
        if (!cus) {
          cus = await customerService.createByBooking(
            phone,
            studio.id,
            email,
            name,
            null, //todo change null to userid when customer can create their own account
          );
          await customerProfileService.createFromNewCustomer(cus);
        }

        customerId = cus.id;
      }
    }

    if (customerId) {
      await customerProfileService.addBookingToProfile(
        customerId,
        totalPrice,
        startTime,
      );
    }

    /*
     *  VALIDATION DONE
     */
    await Booking.create({
      id: generatedBookingId,
      customerId: customerId,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      customerNotes: notes,
      bookingTime: date2DBString(startTime) as any, // original
      bookingEndTime: date2DBString(endTime) as any, // original
      // bookingTime: startTime,
      // bookingEndTime: endTime,
      bookingDurationInMinutes: finalTotalDuration,
      bookingTotalPrice: totalPrice,
      paymentType: "Vor Ort",
      paymentStatus: BookingPaymentStatus.PENDING,
      employeeId: employeeId,
      bookingTypeId: bookingTypeId,
      createdBy: createdBy,
      dynamicEmployee: false,
      agree_newsletter: false,
    });

    const bookingServiceService: BookingServiceService = diManagerV2.get(
      DiToken.BOOKING_SERVICE_SERVICE,
    );
    await bookingServiceService.insertBookingService(
      generatedBookingId,
      serviceIds,
    );
    if (sendEmail) {
      const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const seService: ServiceExtraService = diManagerV2.get(
        DiToken.SERVICE_EXTRA,
      );

      let serviceLists = await sService.getByIds(serviceIds);
      let serviceExtraLists = await seService.getByIds(serviceIds);
      let hierachyServiceList = serviceLists.map((s) => ({
        ...s,
        serviceExtras: serviceExtraLists.filter((se) => se.serviceId === s.id),
      }));
      const emailBookingObj = {
        generatedBookingId,
        name,
        email,
        phone,
        notes,
        startTime: bookingTime,
        startTimeParse: "DD.MM.YYYY HH:mm",
        endTime,
        totalDuration: finalTotalDuration,
        totalPrice,
        customerId,
        employeeId,
        employee,
        dynamicEmployee: false,
        studio: studio.get({ plain: true }),
        services: hierachyServiceList,
        language,
      };

      // Send emails
      const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
      eventBusService.emit(EventTypes.Booking.Created, emailBookingObj);
    }
    return true;
  } catch (err: any) {
    throw new Error(err);
  }
}

// CLIENT
export async function createBooking(input: {
  name: string;
  email: string;
  phone: string;
  notes: string;
  bookingTime: string;
  customerId: number;
  serviceIds: string[];
  employeeId: string;
  bookingTypeId: string;
  dynamicEmployee: boolean;
  language: string;
  createdBy: string;
  agree_newsletter: boolean;
}) {
  try {
    let {
      name,
      email,
      phone,
      notes,
      bookingTime,
      customerId,
      serviceIds,
      employeeId,
      bookingTypeId,
      dynamicEmployee,
      language,
      createdBy,
      agree_newsletter,
    } = input;
    let error =
      isStringError(name, "name") ||
      isStringError(email, "email") ||
      isStringError(phone, "phone") ||
      isStringError(bookingTime, "bookingTime") ||
      isStringError(employeeId, "employeeId") ||
      isStringError(bookingTypeId, "bookingTypeId") ||
      isArrayError(serviceIds, "serviceIds") ||
      isArrayEmptyError(serviceIds, "serviceIds");

    if (error) throw error;
    const studioEmployeeWorkingTimeService: StudioEmployeeWorkingTimeService =
      diManagerV2.get(DiToken.StudioEmployeeWorkingTime);
    const bookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
    const bookingType = await bookingTypeService.getById(bookingTypeId);
    if (bookingType.flexibleTime || bookingType.internal)
      throw new Error("Bad bookingType");

    const studioId = bookingType.studioId;
    let studio = await Studio.findByPk(studioId, { raw: true });
    if (!studio) throw newError(ErrorEnum.NotFound);

    const studioService = diManagerV2.get(DiToken.STUDIO);
    const validStudio = await studioService.studioValid(studioId);
    if (!validStudio) throw new Error("Studio error: Invalid subscription");

    const bookingTimeParts = bookingTime.split(" ");
    if (bookingTimeParts.length !== 2)
      throw new Error("Bad booking time format");
    const weekDate = getISOWeekDate(bookingTimeParts[0]);
    const shift = (
      await studioEmployeeWorkingTimeService.getBusinessHoursByStudioEmployee(
        studioId,
        employeeId,
      )
    )
      .map((e) => e.get({ plain: true }))
      .find((e) => e.dayOfWeek === weekDate.isoDayTxt);
    if (!shift) throw new Error("Outside business hours");
    const openingParts = shift.startTime?.split(":");
    const closingParts = shift.endTime?.split(":");
    if (
      !bookingTimeParts[0] ||
      !openingParts[0] ||
      !openingParts[1] ||
      !closingParts[0] ||
      !closingParts[1]
    )
      throw new Error("Error extracting business hours");
    const storeOpeningTime = new Date(bookingTimeParts[0]);
    storeOpeningTime.setHours(Number.parseInt(openingParts[0]));
    storeOpeningTime.setMinutes(Number.parseInt(openingParts[1]));
    const storeClosingTime = new Date(bookingTimeParts[0]);
    storeClosingTime.setHours(Number.parseInt(closingParts[0]));
    storeClosingTime.setMinutes(Number.parseInt(closingParts[1]));

    serviceIds = [...new Set(serviceIds)];
    const employee = await getUserById(employeeId);
    if (!employee) throw newError(ErrorEnum.NotFound);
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
    const startTime = DBString2Date(bookingTime);
    const endTime = DBString2Date(bookingTime);
    endTime.setUTCMinutes(endTime.getUTCMinutes() + totalDuration);
    if (startTime < storeOpeningTime || endTime > storeClosingTime)
      throw new Error("Outside business hours");

    // Set start time to opening time
    const now = new Date();
    const nowBerlin = convertTZ(now, "Europe/Berlin");
    if (startTime < nowBerlin) throw new Error("Time is in the past");

    const bookingTimeConflicted = await isBookingTimeConflict(
      bookingTime,
      totalDuration,
      employeeId,
      studioId,
    );
    if (bookingTimeConflicted) throw new Error("Booking time conflicted");

    // Get all required resources from the provided serviceIds
    const serviceResourceService: ServiceResourceService = diManagerV2.get(
      DiToken.SERVICE_RESOURCE,
    );
    const requiredResources =
      await serviceResourceService.getRequiredResourceByServiceIds(serviceIds);

    // Remove slots that can't be served due to lack of resources
    if (Object.keys(requiredResources).length) {
      const slotsUnqualifiedForMaximumResources =
        await filterTimeslotsByAvailableResources(
          [bookingTime.replace(" ", "T") + ":00.000Z"],
          studioId,
          totalDuration,
          bookingTimeParts[0],
          [bookingTypeId],
          requiredResources,
          [],
        );
      if (slotsUnqualifiedForMaximumResources.size === 1)
        throw new Error("Maximum resource exceeded");
    }

    // Create/fetch customer
    const customerService = diManagerV2.get(DiToken.CUSTOMER);
    const customerProfileService = diManagerV2.get(DiToken.CUSTOMER_PROFILE);
    let cus;
    if (!customerId) {
      cus = await customerService.createByBooking(
        phone,
        studioId,
        email,
        name,
        null, //todo change null to userid when customer can create their own account
      );

      await customerProfileService.createFromNewCustomer(cus);
    }

    // Validate customer black list
    const ctMapService = diManagerV2.get(DiToken.CUSTOMER_TAG_MAP);
    const isBlackListed = await ctMapService.customerHasTag(
      customerId || cus.get({ plain: true }).id,
      studioId,
      CustomerSystemTag.BLACK_LIST,
      CustomerTagType.SYSTEM,
    );
    if (isBlackListed) throw new Error("Common.Error.General");

    customerProfileService.addBookingToProfile(
      customerId || cus.get({ plain: true }).id,
      totalPrice,
      startTime,
    );

    // Update name if possible
    await customerProfileService.tryUpdateName(
      customerId || cus.get({ plain: true }).id,
      name,
    );

    /////////////////////////////////
    //////// DONE VALIDATION ////////
    ////// START CREATE BOOKING /////
    /////////////////////////////////
    const generatedBookingId = uuidv4();
    const booking = await Booking.create({
      id: generatedBookingId,
      customerId: customerId || cus.id,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      customerNotes: notes,
      bookingTime: startTime, // original
      bookingEndTime: endTime, // original
      // bookingTime: date2DBString(startTime) as any,
      // bookingEndTime: date2DBString(endTime) as any,
      bookingDurationInMinutes: totalDuration,
      bookingTotalPrice: totalPrice,
      paymentType: "Vor Ort",
      paymentStatus: BookingPaymentStatus.PENDING,
      employeeId: employeeId,
      bookingTypeId: bookingTypeId,
      dynamicEmployee: dynamicEmployee ?? false,
      language: language ?? LANGUAGE.GERMAN,
      createdBy: createdBy ?? null,
      agree_newsletter: agree_newsletter ?? false,
    });

    await Promise.all(
      serviceIds.map((serviceId) =>
        BookingService.create({
          id: uuidv4(),
          bookingId: generatedBookingId,
          serviceId: serviceId,
        }),
      ),
    );

    /**
     * Sending emails
     */
    let serviceLists = await sService.getByIds(serviceIds);
    let serviceExtraLists = await seService.getByIds(serviceIds);
    let hierachyServiceList = serviceLists.map((s) => ({
      ...s,
      serviceExtras: serviceExtraLists.filter((se) => se.serviceId === s.id),
    }));
    const emailBookingObj = {
      generatedBookingId,
      name,
      email,
      phone,
      notes,
      startTime,
      endTime,
      services: hierachyServiceList,
      totalDuration,
      totalPrice,
      customerId,
      employeeId,
      employee,
      dynamicEmployee,
      studio,
      language,
    };

    // Send emails
    const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
    eventBusService.emit(EventTypes.Booking.Created, emailBookingObj);

    // Save phone number to the user account if not existed
    if (createdBy) {
      const userService = diManager.get(DiToken.USER);
      await userService.updatePhoneNumber(createdBy, phone, false);
    }
    return booking;
  } catch (err: any) {
    throw new Error(err);
  }
}

/**
 *
 * @param {*} bookingTime : example "2025-07-20 15:40"
 * @param {*} totalDurationInMinutes: example 90
 * @param {*} employeeId: a 64base string
 * @returns true | false
 */
export async function isBookingTimeConflict(
  bookingTime: string,
  totalDurationInMinutes: number,
  employeeId: string,
  studioId: string,
) {
  try {
    const bookingTimeDate = DBString2Date(bookingTime);
    const bookingEndTimeDate = DBString2Date(bookingTime);
    bookingEndTimeDate.setUTCMinutes(
      bookingEndTimeDate.getUTCMinutes() + totalDurationInMinutes,
    );
    const dayStart = new Date(bookingTime);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(bookingTime);
    dayEnd.setUTCHours(23, 59, 59, 0);

    // Application booking types
    const bookingTypes = (
      await BookingType.findAll({ where: { studioId } })
    ).map((e) => e.get({ plain: true }));
    const bookingTypeIds = bookingTypes.map((e) => e.id);

    const existingBookings = await Booking.findAll({
      attributes: ["bookingTime", "bookingDurationInMinutes"],
      where: {
        [Op.and]: [
          { bookingTime: { [Op.lt]: dayEnd } },
          { bookingEndTime: { [Op.gte]: dayStart } },
          { status: "open" },
          { employeeId: employeeId },
          { bookingTypeId: { [Op.in]: bookingTypeIds } },
        ],
      },
      raw: true,
    });
    const conflicted = isConflicting(
      bookingTimeDate,
      totalDurationInMinutes,
      existingBookings,
    );
    return conflicted;
  } catch (err: any) {
    throw new Error(err);
  }
}

function getOverlapBookings(
  givenStart: Date,
  givenDuration: number,
  existingBookings: any[],
  excludeIds: Set<string>,
) {
  const givenEnd = new Date(givenStart.getTime() + givenDuration * 60_000); // convert minutes to ms
  const res = existingBookings.filter((booking) => {
    if (excludeIds.has(booking.id)) return false;
    const existingStart = new Date(booking.bookingTime);
    const existingEnd = new Date(
      existingStart.getTime() + booking.bookingDurationInMinutes * 60_000,
    );
    return givenStart < existingEnd && existingStart < givenEnd;
  });
  return res;
}

function isConflicting(
  givenStart: Date,
  givenDuration: number,
  existingBookings: any[],
) {
  const givenEnd = new Date(givenStart.getTime() + givenDuration * 60_000); // convert minutes to ms

  return existingBookings.some((booking) => {
    const existingStart = new Date(booking.bookingTime);
    const existingEnd = new Date(
      existingStart.getTime() + booking.bookingDurationInMinutes * 60_000,
    );

    // Check for overlap
    return givenStart < existingEnd && existingStart < givenEnd;
  });
}

export async function cancelBooking(
  id: string,
  sendEmailNotification: boolean,
) {
  try {
    let booking = await Booking.findByPk(id);
    if (!booking) throw newError(ErrorEnum.NotFound);

    if (booking.status === "cancel") throw newError(ErrorEnum.BadRequest);

    const bookingType = await BookingType.findByPk(booking.bookingTypeId, {
      raw: true,
    });
    if (!bookingType) throw newError(ErrorEnum.NotFound);

    const employee = await (User as any).findByPk(booking.employeeId);
    if (!employee) throw newError(ErrorEnum.NotFound);

    const bookingTypeService: BookingTypeService = diManagerV2.get(
      DiToken.BOOKING_TYPE,
    );
    const studio = await bookingTypeService.getStudioByBookingType(
      booking.bookingTypeId,
    );
    if (!studio) throw newError(ErrorEnum.NotFound);

    booking.status = BookingStatus.CANCEL;
    await booking.save();

    const bookingDTO: any = {
      ...booking.get({ plain: true }),
      employee: employee.get({ plain: true }),
      studio: studio.get({ plain: true }),
    };

    // Send email
    if (!bookingDTO.internal && sendEmailNotification) {
      const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
      eventBusService.emit(EventTypes.Booking.Cancelled, bookingDTO);
    }
    return bookingDTO;
  } catch (err: any) {
    throw new Error(err);
  }
}

export async function bookingEditAdmin(input: any) {
  try {
    const { employeeId } = input;
    const error =
      isStringError(input.bookingTime, "bookingTime") ||
      isPositiveNumberError(
        input.bookingDurationInMinutes,
        "bookingDurationInMinutes",
      ) ||
      isBooleanError(input.sendNotification, "sendNotification");
    if (error) throw error;
    const booking = await Booking.findByPk(input.id);
    if (!booking) throw newError(ErrorEnum.NotFound);

    const formatMySQLDate = (mysqlDate: any) => {
      const date = new Date(mysqlDate); // Sequelize gives '2025-09-03T08:15:00.000Z'

      const pad = (n: number) => n.toString().padStart(2, "0");

      const year = date.getFullYear();
      const month = pad(date.getMonth() + 1);
      const day = pad(date.getDate());
      const hours = pad(date.getHours()); // <-- local time
      const minutes = pad(date.getMinutes());

      return `${year}-${month}-${day} ${hours}:${minutes}`;
    };
    const oldBookingTime = formatMySQLDate(booking.bookingTime);

    const bookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
    const studio = await bookingTypeService.getStudioByBookingType(
      booking.bookingTypeId,
    );
    const employee = await (User as any).findByPk(
      employeeId ?? booking.employeeId,
    );
    const bookingTime = input.bookingTime;
    const customerNotes = input.customerNotes ?? "";
    // Validate that bookingEndTime is larger than bookingTime if bookingEndTime is provided
    const startTime = germanString2Date(bookingTime);
    let endTime = germanString2Date(bookingTime);
    endTime.setMinutes(startTime.getMinutes() + input.bookingDurationInMinutes);

    booking.bookingTime = startTime;
    booking.bookingEndTime = endTime;
    booking.bookingDurationInMinutes = input.bookingDurationInMinutes;
    // booking.bookingTime = date2DBString(startTime);
    // booking.bookingEndTime = date2DBString(endTime);
    booking.customerNotes = customerNotes;
    if (employeeId) booking.employeeId = employeeId;
    const updatedBooking = await booking.save();

    if (input.sendNotification) {
      const bookingNotiObj = {
        ...booking.get({ plain: true }),
        totalPrice: booking.bookingTotalPrice,
        bookingTime: oldBookingTime,
        employee: employee.get({ plain: true }),
        studio: studio.get({ plain: true }),
      };

      // Send emails
      const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
      eventBusService.emit(EventTypes.Booking.Rescheduled, {
        booking: bookingNotiObj,
        oldTimeStr: oldBookingTime,
        oldEmployeeId: employeeId,
        newEmployeeId: employeeId,
      });
    }
    return updatedBooking;
  } catch (err: any) {
    throw new Error(err);
  }
}

const SLOT_GENERATION_STRATEGY_KEY = "slotGenerationStrategy";

type SlotGenerationStrategy =
  | { type: "default" }
  | { type: "exactMinutesTimestamps"; minuteValues: number[] };

function parseExactMinuteValues(value: unknown): number[] {
  if (typeof value !== "string") return [];

  const rawValues = value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (!rawValues.length) return [];

  const minuteValues = rawValues.map((part) => Number(part));
  const valid = minuteValues.every(
    (minute) => Number.isInteger(minute) && minute >= 0 && minute <= 59,
  );
  if (!valid) return [];

  return [...new Set(minuteValues)].sort((a, b) => a - b);
}

function parseStudioSettingValue(value: unknown): any {
  let parsed: any = value;
  while (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  return parsed && typeof parsed === "object" ? parsed : null;
}

async function getSlotGenerationStrategy(
  studioId: string,
): Promise<SlotGenerationStrategy> {
  try {
    const studioSettingsService: StudioSettingsService = diManagerV2.get(
      DiToken.STUDIO_SETTING,
    );
    const setting = await studioSettingsService.getStudioSetting(
      studioId,
      SLOT_GENERATION_STRATEGY_KEY,
    );
    if (!setting) return { type: "default" };

    const parsed = parseStudioSettingValue(setting.value);
    const isExactMinutesTimestamps = parsed?.type === "exactMinutesTimestamps";
    if (!isExactMinutesTimestamps) return { type: "default" };

    const minuteValues = parseExactMinuteValues(parsed.values);
    if (!minuteValues.length) return { type: "default" };

    return { type: "exactMinutesTimestamps", minuteValues };
  } catch {
    return { type: "default" };
  }
}

async function getEmployeeShiftForDate(
  studioId: string,
  employeeId: string,
  dateStr: string,
) {
  const studioEmployeeWorkingTimeService: StudioEmployeeWorkingTimeService =
    diManagerV2.get(DiToken.StudioEmployeeWorkingTime);
  const weekDate = getISOWeekDate(dateStr);

  const shift = (
    await studioEmployeeWorkingTimeService.getBusinessHoursByStudioEmployee(
      studioId,
      employeeId,
    )
  )
    .map((e) => e.get({ plain: true }))
    .find((e) => e.dayOfWeek === weekDate.isoDayTxt);

  return shift ?? null;
}

function generateExactMinutesTimestampsSlots(
  shiftStartTime: Date,
  shiftEndTime: Date,
  totalDuration: number,
  minuteValues: number[],
): string[] {
  const latestStartTime = new Date(
    shiftEndTime.getTime() - totalDuration * 60_000,
  );
  const allowedMinutes = new Set(minuteValues);
  const slots: string[] = [];

  const cursor = new Date(shiftStartTime.getTime());
  cursor.setUTCSeconds(0, 0);

  while (cursor.getTime() <= latestStartTime.getTime()) {
    if (allowedMinutes.has(cursor.getUTCMinutes())) {
      slots.push(cursor.toISOString());
    }
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
  }

  return slots;
}

export async function getAvailableTimeslots(
  excludeBookingIds: string[],
  dateStr: string,
  totalDuration: number,
  studioId: string,
  employeeId: string,
  requiredResources: any,
) {
  try {
    let result: { slots: string[]; existingBookings: number } = {
      slots: [],
      existingBookings: 0,
    };
    const dayStart = new Date(dateStr);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dateStr);
    dayEnd.setUTCHours(23, 59, 59, 0);

    // Get studio
    const studio = await Studio.findByPk(studioId, { raw: true });
    if (!studio) throw newError(ErrorEnum.NotFound);

    // Application booking types
    const bookingTypes = (
      await BookingType.findAll({ where: { studioId } })
    ).map((e) => e.get({ plain: true }));
    const bookingTypeIds = bookingTypes.map((e) => e.id);

    // Get existing bookings
    let bookings = await Booking.findAll({
      attributes: [
        "bookingTime",
        "bookingEndTime",
        "bookingDurationInMinutes",
        "id",
        "employeeId",
      ],
      where: {
        [Op.and]: [
          { bookingTime: { [Op.lt]: dayEnd } },
          { bookingEndTime: { [Op.gte]: dayStart } },
          { status: "open" },
          {
            id: {
              [Op.notIn]: excludeBookingIds,
            },
          },
          {
            employeeId: employeeId,
          },
          {
            bookingTypeId: {
              [Op.in]: bookingTypeIds,
            },
          },
        ],
      },
      raw: true,
    });
    bookings = bookings.sort(
      (a, b) => a.bookingTime.getTime() - b.bookingTime.getTime(),
    );
    const interval = 15;
    const onlyDate = new Date(dateStr).toISOString().split("T")[0];
    if (!onlyDate) throw newError(ErrorEnum.BadRequest);

    const shift = await getEmployeeShiftForDate(studioId, employeeId, dateStr);
    result.existingBookings = bookings.length;
    if (!shift) return result;
    const openingParts = shift.startTime?.split(":");
    const closingParts = shift.endTime?.split(":");
    if (
      !openingParts[0] ||
      !openingParts[1] ||
      !closingParts[0] ||
      !closingParts[1]
    )
      throw new Error("Error extracting business hours");
    const employeeShiftStartTime = new Date(onlyDate);
    employeeShiftStartTime.setUTCHours(Number.parseInt(openingParts[0]));
    employeeShiftStartTime.setUTCMinutes(Number.parseInt(openingParts[1]));
    const employeeShiftEndTime = new Date(onlyDate);
    employeeShiftEndTime.setUTCHours(Number.parseInt(closingParts[0]));
    employeeShiftEndTime.setUTCMinutes(Number.parseInt(closingParts[1]));
    let foundSlots: string[] = [];
    const slotGenerationStrategy = await getSlotGenerationStrategy(studioId);

    // filter out bookings outside business hours
    // i.e: bookings that were created by store managers
    bookings = bookings.filter((e) => {
      const correctTime = new Date(e.bookingTime);
      correctTime.setUTCHours(e.bookingTime.getHours());
      const correctEndTime = new Date(e.bookingEndTime);
      correctEndTime.setUTCHours(e.bookingEndTime.getHours());
      return (
        correctEndTime.getTime() >= employeeShiftStartTime.getTime() &&
        correctTime.getTime() <= employeeShiftEndTime.getTime()
      );
    });

    // Set start time to opening time
    const now = new Date();
    const timezone = studio?.timezone ?? "Europe/Berlin";
    const zdt = Temporal.Now.zonedDateTimeISO(timezone);
    const nowBerlin = new Date(zdt.epochMilliseconds);

    if (slotGenerationStrategy.type === "exactMinutesTimestamps") {
      foundSlots = generateExactMinutesTimestampsSlots(
        employeeShiftStartTime,
        employeeShiftEndTime,
        totalDuration,
        slotGenerationStrategy.minuteValues,
      );
    } else {
      let startTime = new Date(`${onlyDate}T00:00:00.000Z`);
      let bookingIdx = 0;
      startTime.setUTCHours(Number.parseInt(openingParts[0]));
      startTime.setUTCMinutes(Number.parseInt(openingParts[1]));

      // Check special cases: a booking existed before opening time
      // Then set startTime to the end of that booking and increase current booking index
      if (bookings.length) {
        const firstBooking = bookings[0];
        if (firstBooking) {
          const firstBookingStartTime = new Date(
            `${firstBooking.bookingTime}Z`,
          );
          if (firstBookingStartTime.getTime() < startTime.getTime()) {
            const firstBookingEndTime = new Date(
              `${firstBooking.bookingEndTime}Z`,
            );
            startTime.setTime(firstBookingEndTime.getTime());
            bookingIdx = bookingIdx + 1;
          }
        }
      }

      while (true) {
        const endTime = new Date(startTime);
        endTime.setUTCMinutes(endTime.getUTCMinutes() + totalDuration);
        if (endTime > employeeShiftEndTime) {
          break;
        }

        if (bookings.length && bookingIdx < bookings.length) {
          const currBooking = bookings[bookingIdx];
          if (currBooking) {
            const bookingStart = new Date(`${currBooking.bookingTime}Z`);
            const bookingEnd = new Date(bookingStart);
            bookingEnd.setUTCMinutes(
              bookingEnd.getUTCMinutes() + currBooking.bookingDurationInMinutes,
            );
            const conflict = !(
              endTime.getTime() <= bookingStart.getTime() ||
              startTime.getTime() >= bookingEnd.getTime()
            );
            if (bookingEnd.getTime() < startTime.getTime()) {
              bookingIdx += 1;
              continue;
            }

            // If it's conflict with current booking then
            // set next startTime to the end of that booking's end time
            // and increase current examined booking index by 1
            if (conflict) {
              startTime.setTime(bookingEnd.getTime());
              bookingIdx += 1;
            } else {
              // If it's not conflicted and not in the past, push to result
              if (startTime > nowBerlin) {
                foundSlots.push(startTime.toISOString());
              }
              if (bookings.length && bookingIdx - 1 >= 0) {
                const prevBooking = bookings[bookingIdx - 1];
                if (prevBooking) {
                  const prevBookingStart = new Date(
                    `${prevBooking.bookingTime}Z`,
                  );
                  const prevBookingEnd = new Date(prevBookingStart);
                  prevBookingEnd.setUTCMinutes(
                    prevBookingEnd.getUTCMinutes() +
                    prevBooking.bookingDurationInMinutes,
                  );
                  if (startTime.getTime() === prevBookingEnd.getTime()) {
                    startTime.setUTCMinutes(
                      startTime.getUTCMinutes() + interval * 2,
                    );
                  } else {
                    startTime.setUTCMinutes(
                      startTime.getUTCMinutes() + interval,
                    );
                  }
                }
              } else {
                startTime.setUTCMinutes(startTime.getUTCMinutes() + interval);
              }
              if (startTime.getTime() === bookingEnd.getTime()) {
                startTime.setUTCMinutes(startTime.getUTCMinutes() + 30);
              }
            }
          }
        } else {
          // If there is no existing bookings, push the time to results & increase by `internval`
          if (startTime > now) {
            foundSlots.push(startTime.toISOString());
          }
          startTime.setUTCMinutes(startTime.getUTCMinutes() + interval);
        }
      }
    }

    const allBookings = await getAllBookingByStudioDate(
      studioId,
      dateStr,
      bookingTypeIds,
    );

    // Fix time, the slots represent salon's time but it's save in UTC, this makes
    foundSlots = fixAvailableSlotTime(foundSlots, timezone, nowBerlin);

    // Remove slots that can't be served due to lack of resources
    if (Object.keys(requiredResources).length) {
      const slotsUnqualifiedForMaximumResources =
        await filterTimeslotsByAvailableResources(
          foundSlots,
          studioId,
          totalDuration,
          dateStr,
          bookingTypeIds,
          requiredResources,
          allBookings,
        );
      foundSlots = foundSlots.filter(
        (slot: any) => slotsUnqualifiedForMaximumResources.has(slot) === false,
      );
    }

    // Final check if any found slots conflicts with existing bookings
    const allBookingsByEmployee = allBookings.filter(
      (e: any) => e.employeeId === employeeId,
    );
    const afterFiltered = foundSlots.filter((e: any) => {
      const slotTime = new Date(e);
      const slotEndTime = new Date(e);
      slotEndTime.setUTCMinutes(slotEndTime.getUTCMinutes() + totalDuration);
      return allBookingsByEmployee.every((b: any) => {
        const conflict =
          b.bookingTime < slotEndTime && slotTime < b.bookingEndTime;
        return conflict === false;
      });
    });

    result.slots = afterFiltered;
    return result;
  } catch (err: any) {
    throw new Error(err);
  }
}

// Here foundSlots are string like 2024-06-05T10:00:00Z, which is 10:00 UTC,
// But we mean 10:00 localtime, for example 10:00 Berlin time, which is 09:00 UTC
// So we need to remove the "Z" at the end of the string to interpret it as local time
function fixAvailableSlotTime(
  foundSlots: string[],
  timezone: string,
  localTime: Date,
) {
  const nowInSalonTimezone = Temporal.Instant.from(localTime.toISOString())
    .toZonedDateTimeISO(timezone)
    .toPlainDateTime();

  return foundSlots.filter((slot) => {
    // Your slots have Z, but according to your business logic,
    // their displayed date/time should be interpreted as salon-local time.
    const slotLocalDateTime = Temporal.PlainDateTime.from(
      slot.replace(/Z$/, ""),
    );

    return (
      Temporal.PlainDateTime.compare(slotLocalDateTime, nowInSalonTimezone) > 0
    );
  });
}

export async function filterTimeslotsByAvailableResources(
  slots: any,
  studioId: string,
  totalDuration: number,
  dateStr: string,
  bookingTypeIds: string[],
  requiredResources: any,
  allBookings: any,
) {
  try {
    const results = new Set();
    // Validate and filter out found slots over available equipments
    const serviceResourceService: ServiceResourceService = diManagerV2.get(
      DiToken.SERVICE_RESOURCE,
    );
    if (!allBookings || allBookings?.length === 0) {
      allBookings = await getAllBookingByStudioDate(
        studioId,
        dateStr,
        bookingTypeIds,
      );
    }
    const usedResourcesCache: any = {};
    for (let slot of slots) {
      let overlappedBookings: any[] = [];
      let excludeOverlappedIds = new Set<string>();
      const overlapped = getOverlapBookings(
        new Date(slot),
        totalDuration,
        allBookings,
        excludeOverlappedIds,
      );
      for (let ol of overlapped) excludeOverlappedIds.add(ol.id);
      overlappedBookings = [...overlappedBookings, ...overlapped];

      // usedResourcesCache store the used resources of each booking to prevent re-query

      // there are overlapped bookings for this slot
      // so check if they used up all resources
      if (overlappedBookings.length) {
        //  usedResources store the data of the resource and its quantity
        //  to understand number of resources being used by all overlappedBookings
        let usedResources: any = {};

        // for each booking, query for their used resources
        for (let ob of overlappedBookings) {
          // urs stores the resources, one key-value === one resource being used 1 time
          let urs;

          if (ob.id in usedResourcesCache) {
            urs = structuredClone(usedResourcesCache[ob.id]);
          } else {
            // return the dict of all resources being used,
            // key === id of the resource, value === the resource object
            const resources =
              await serviceResourceService.getUsedResourcesByBooking(ob.id);

            urs = structuredClone(resources);
            usedResourcesCache[ob.id] = structuredClone(resources);
          }

          for (let key of Object.keys(urs)) {
            if (key in usedResources) {
              usedResources[key] = {
                resource: usedResources[key].resource,
                quantity: urs[key].need + usedResources[key].quantity,
              };
            } else {
              usedResources[key] = {
                resource: urs[key].resource,
                quantity: urs[key].need,
              };
            }
          }
        }

        for (let resourceId of Object.keys(requiredResources)) {
          if (resourceId in usedResources) {
            const stock = requiredResources[resourceId].resource.quantity;
            const remaining = stock - usedResources[resourceId].quantity;
            const required = requiredResources[resourceId].required;
            if (remaining < required) results.add(slot);
          }
        }
      }
    }
    return results;
  } catch (err: any) {
    throw new Error(err);
  }
}

export async function getAllBookingByStudioDate(
  studioId: string,
  dateStr: string,
  bookingTypeIds: string[],
) {
  try {
    const studioEmployeeService: StudioEmployeeService = diManagerV2.get(
      DiToken.STUDIO_EMPLOYEE,
    );
    const employeesOfStudio =
      await studioEmployeeService.getByStudioId(studioId);
    const employeeIds = employeesOfStudio.map((e) => e.relationShip.employeeId);

    const employeeIdsPlaceholders = employeeIds.map(() => "?").join(",");
    const bookingTypeIdsPlaceholders = bookingTypeIds.map(() => "?").join(",");

    const dayStart = new Date(dateStr);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dateStr);
    dayEnd.setUTCHours(23, 59, 59, 0);
    let [bookings]: any = await pool.execute(
      `
        SELECT *
        FROM booking
        WHERE bookingTime < ?
        AND bookingEndTime >= ?
        AND status = 'open'
        AND employeeId IN (${employeeIdsPlaceholders}) AND bookingTypeId IN (${bookingTypeIdsPlaceholders})
      `,
      [dayEnd, dayStart, ...employeeIds, ...bookingTypeIds],
    );
    const bookingsDTO = bookings.map((e: any) => ({
      ...e,
      bookingTime: new Date(e.bookingTime?.replace(" ", "T") + ".000Z"),
      bookingEndTime: new Date(e.bookingEndTime?.replace(" ", "T") + ".000Z"),
    }));
    return bookingsDTO;
  } catch (err: any) {
    throw new Error(err);
  }
}

export async function getMyBookings(
  userId: string,
  pageSize: number,
  pageIndex: number,
  sortBy: string,
  sortOrder: string,
) {
  try {
    // let assignedStudios = await Studio.findAll({});

    let bookings = await Booking.findAll({
      where: {
        createdBy: userId,
        customerId: {
          [Op.not]: null,
        },
      },
      limit: pageSize,
      offset: (pageIndex - 1) * pageSize,
      order: [[sortBy, sortOrder]],
      raw: true,
    });

    const bookingTypeIds = bookings.map((e) => e.bookingTypeId);

    const bookingTypes = await BookingType.findAll({
      where: {
        id: {
          [Op.in]: bookingTypeIds,
        },
        default: true,
      },
      raw: true,
    });
    const studioIds = bookingTypes.map((e) => e.studioId);
    const studios = await Studio.findAll({
      where: {
        id: {
          [Op.in]: studioIds,
        },
      },
      raw: true,
    });

    // aggregate
    const bookingsDTO = bookings.map((e) => {
      const bookingType = bookingTypes.find((f) => f.id === e.bookingTypeId);
      const studio = studios.find((f) => f.id === bookingType?.studioId);
      return {
        ...e,
        bookingType: bookingType ?? null,
        studio: studio ?? null,
      };
    });
    return bookingsDTO;
  } catch (err: any) {
    throw new Error(err);
  }
}
