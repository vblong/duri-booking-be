import { BookingServiceService } from "../../modules/booking-service/booking_service_service.js";
import { BookingTypeService } from "../../modules/booking-type/booking-type.service.js";
import { BookingManagementService } from "../../modules/booking/booking_service.js";
import {
  SERVICE_MODEL_TOKEN,
  SERVICE_TOKEN,
} from "../../modules/core/service-token.js";
import { ServiceCatalogService } from "../../modules/service-catalog/service_catalog_service.js";
import { ServiceEmployeeService } from "../../modules/service-employee/service-employee.service.js";
import { ServiceExtraEmployeeService } from "../../modules/service-extra-employee/service-extra-employee.service.js";
import { ServiceExtraService } from "../../modules/service-extra/service_extra.service.js";
import { ServiceGroupService } from "../../modules/service-group/service-groups_service.js";
import { ServiceService } from "../../modules/service/service_service.js";
import { StudioEmployeeWorkingTimeService } from "../../modules/studio-employee-working-time/studio-employee-working-time-service.js";
import { StudioEmployeeService } from "../../modules/studio-employee/studio-employee.service.js";
import { StudioService } from "../../modules/studio/studio_service.js";
import { UserService } from "../../modules/user/user_service.js";
import { UserTokenService } from "../../src/modules/user-token/user-token.service.js";

export class DependencyManager {
  constructor() {
    this.services = {};
  }

  initialRegister() {
    this.register(
      SERVICE_TOKEN.BOOKING,
      () => new BookingManagementService(SERVICE_MODEL_TOKEN.BOOKING)
    );
    this.register(SERVICE_TOKEN.BOOKING_SERVICE_SERVICE, () => new BookingServiceService(SERVICE_MODEL_TOKEN.BOOKING_SERVICE));
    this.register(
      SERVICE_TOKEN.BOOKING_TYPE,
      () => new BookingTypeService(SERVICE_MODEL_TOKEN.BOOKING_TYPE)
    );
    this.register(
      SERVICE_TOKEN.USER,
      () => new UserService(SERVICE_MODEL_TOKEN.USER)
    );
    this.register(SERVICE_TOKEN.USER_TOKEN, () => new UserTokenService());
    this.register(
      SERVICE_TOKEN.STUDIO,
      () => new StudioService(SERVICE_MODEL_TOKEN.STUDIO)
    );
    this.register(
      SERVICE_TOKEN.STUDIO_EMPLOYEE,
      () => new StudioEmployeeService(SERVICE_MODEL_TOKEN.STUDIO_EMPLOYEE)
    );
    this.register(
      SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME,
      () =>
        new StudioEmployeeWorkingTimeService(
          SERVICE_MODEL_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME
        )
    );
    this.register(
      SERVICE_TOKEN.SERVICE_EMPLOYEE,
      () => new ServiceEmployeeService(SERVICE_MODEL_TOKEN.SERVICE_EMPLOYEE)
    );
    this.register(
      SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
      () =>
        new ServiceExtraEmployeeService(
          SERVICE_MODEL_TOKEN.SERVICE_EXTRA_EMPLOYEE
        )
    );
    this.register(
      SERVICE_TOKEN.SERVICE_CATALOG,
      () => new ServiceCatalogService(SERVICE_MODEL_TOKEN.SERVICE_CATALOG)
    );
    this.register(
      SERVICE_TOKEN.SERVICE_GROUP,
      () => new ServiceGroupService(SERVICE_MODEL_TOKEN.SERVICE_GROUP)
    );
    this.register(
      SERVICE_TOKEN.SERVICE,
      () => new ServiceService(SERVICE_MODEL_TOKEN.SERVICE)
    );
    this.register(
      SERVICE_TOKEN.SERVICE_EXTRA,
      () => new ServiceExtraService(SERVICE_MODEL_TOKEN.SERVICE_EXTRA)
    );
  }

  register(name, factory) {
    this.services[name] = factory(this);
  }

  get(name) {
    return this.services[name];
  }
}
