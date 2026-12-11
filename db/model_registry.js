import { Booking, defineBooking } from "../src/modules/booking/booking_model.js";
import {
  defineServiceCatalog,
  ServiceCatalog,
} from "../src/modules/service/service-catalog/service_catalog_model.js";
import {
  defineServiceGroup,
  ServiceGroup,
} from "../src/modules/service/service-group/service_group_model.js";
import {
  defineServiceExtra,
  ServiceExtra,
} from "../src/modules/service/service-extra/service_extra_model.js";
import {
  defineService,
  Service,
} from "../src/modules/service/service/service_model.js";
import { defineUser } from "../modules/user/user_model.js";
import { sequelize } from "./sequelize.js";
import { defineBookingType } from "../src/modules/booking-type/booking-type.model.js";
import { definePaymentType } from "../modules/payment_type/payment_type.model.js";
import { definePaymentMetadata } from "../modules/payment_metadata/payment_metadata.model.js";
import { definePaymentStudio } from "../modules/payment_studio/payment_studio.model.js";
import { definePayment } from "../modules/payment/payment.model.js";
import { defineServiceEmployee } from "../src/modules/studio/service-employee/service-employee.model.js";
import { defineServiceExtraEmployee } from "../src/modules/studio/service-extra-employee/service-extra-employee.model.js";

import { defineUserToken } from "../src/modules/user-token/user-token.model.js";
import { defineRole } from "../src/modules/role/role.model.js";
import { defineUserRole } from "../src/modules/user-role/user-role.model.js";
import { defineStudioEmployee, StudioEmployee } from "../src/modules/studio/studio-employee/studio-employee.model.js";
import { defineStudioSetting } from "../src/modules/studio-settings/studio-settings.model.js";
import { defineSubscriptionPlan } from "../src/modules/subscription-plan/subscription-plan.model.js";
import { defineSubscriptionUser } from "../src/modules/subscription-user/subscription-user.model.js";
import { defineSubscriptionUserHistory } from "../src/modules/subscription-user-history/subscription-user-history.model.js";
import { defineResource } from "../src/modules/resource/resource.model.js";
import { defineServiceResource } from "../src/modules/resource/service-resource/service-resource.model.js";
import { defineNotificationPrerences } from "../src/modules/notification-preferences/notification-preferences.model.js";
import { defineWaitList } from "../src/modules/wait-list/wait-list.model.js";
import { defineWaitListService } from "../src/modules/wait-list-services/wait-list-service.model.js";
import { defineCustomer } from "../src/modules/customers/customer/customer.model.js";
import { defineCustomerProfile } from "../src/modules/customers/customer-profile/customer-profile.model.js";
import { defineCustomerNote } from "../src/modules/customers/customer-note/customer-note.model.js";
import { defineCustomerTag } from "../src/modules/customers/customer-tag/customer-tag.model.js";
import { defineCustomerTagMap } from "../src/modules/customers/customer-tag/customer-tag-map.model.js";
import { defineSubscriptionUserInvoice } from "../src/modules/subscription-user-invoice/subscription-user-invoice.model.js";
import { defineStudioEmployeeImage } from "../src/modules/studio-employee-image/studio-employee-image.model.js";
import {
  defineStudioRole,
  StudioRole as StudioRoleModel,
} from "../src/modules/studio-role/studio-role.model.js";
import {
  defineStudioRolePermission,
  StudioRolePermission as StudioRolePermissionModel,
} from "../src/modules/studio-role/studio-role-permission.model.js";
import {
  defineStudioSupportAccess,
  StudioSupportAccess,
} from "../src/modules/support-access/support-access.model.js";
import { defineStudioEmployeeWorkingTime } from "../src/modules/studio-employee-working-time/studio-employee-working-time.model.js";
import { defineStudio, Studio } from "../src/modules/studio/studio_model.js";
import { BookingService, defineBookingService } from "../src/modules/booking/booking-service/booking_service_model.js";

export let User = null;
// export let UserToken = null;
// export let Studio = null;
// export let ServiceCatalog = null;
// export let ServiceGroup = null;
// export let Service = null;
// export let ServiceEmployee = null;
// export let ServiceExtra = null;
// export let ServiceExtraEmployee = null;
// export let Booking = null;
// export let BookingType = null;
// export let BookingService = null;
// export let StudioEmployee = null;
// export let StudioEmployeeWorkingTime = null;
export let PaymentType = null;
export let PaymentMetadata = null;
export let PaymentStudio = null;
export let Payment = null;

export function registerModels() {
  // Auth/User
  defineRole(sequelize);
  User = defineUser(sequelize);
  defineUserRole(sequelize);
  models["User"] = User;
  defineUserToken(sequelize);

  // Studio
  defineStudio(sequelize);
  defineStudioRole(sequelize);
  defineStudioRolePermission(sequelize);
  defineStudioSupportAccess(sequelize);
  defineStudioSetting(sequelize);

  // Service
  defineServiceCatalog(sequelize);
  defineServiceGroup(sequelize);
  defineService(sequelize);
  defineServiceEmployee(sequelize);  
  defineServiceExtra(sequelize);
  defineServiceExtraEmployee(sequelize);
  
  // Booking
  defineBookingType(sequelize);
  defineBooking(sequelize);  
  defineBookingService(sequelize);

  // Subscription
  defineSubscriptionPlan(sequelize);
  defineSubscriptionUser(sequelize);
  defineSubscriptionUserHistory(sequelize);

  // Resource
  defineResource(sequelize);
  defineServiceResource(sequelize);

  // Service Resource
  defineNotificationPrerences(sequelize);
  defineWaitList(sequelize);
  defineWaitListService(sequelize);

  // Customer
  defineCustomer(sequelize);
  defineCustomerProfile(sequelize);
  defineCustomerNote(sequelize);
  defineCustomerTag(sequelize);
  defineCustomerTagMap(sequelize);
  defineSubscriptionUserInvoice(sequelize);
  defineStudioEmployeeImage(sequelize);

  defineStudioEmployee(sequelize);
  StudioEmployee.belongsTo(StudioRoleModel, { foreignKey: "studioRoleId" });
  StudioRoleModel.hasMany(StudioEmployee, { foreignKey: "studioRoleId" });

  defineStudioEmployeeWorkingTime(sequelize);
  // StudioEmployeeWorkingTime = defineStudioEmployeeWorkingTime(sequelize);
  // models["StudioEmployeeWorkingTime"] = StudioEmployeeWorkingTime;

  PaymentType = definePaymentType(sequelize);
  PaymentMetadata = definePaymentMetadata(sequelize);
  PaymentStudio = definePaymentStudio(sequelize);
  Payment = definePayment(sequelize);

  // Associations
  User.hasMany(Studio, { foreignKey: "createdBy" });
  Studio.belongsTo(User, { foreignKey: "createdBy" });

  Studio.hasMany(StudioRoleModel, { foreignKey: "studioId" });
  StudioRoleModel.belongsTo(Studio, { foreignKey: "studioId" });
  StudioRoleModel.hasMany(StudioRolePermissionModel, {
    foreignKey: "studioRoleId",
  });
  StudioRolePermissionModel.belongsTo(StudioRoleModel, {
    foreignKey: "studioRoleId",
  });

  StudioSupportAccess.belongsTo(Studio, { foreignKey: "studioId" });
  StudioSupportAccess.belongsTo(User, { foreignKey: "userId", as: "user" });
  StudioSupportAccess.belongsTo(User, {
    foreignKey: "grantedBy",
    as: "grantor",
  });
  StudioSupportAccess.belongsTo(StudioRoleModel, {
    foreignKey: "studioRoleId",
  });

  Studio.hasMany(ServiceCatalog, { foreignKey: "studioId" });
  ServiceCatalog.belongsTo(Studio, { foreignKey: "studioId" });

  ServiceCatalog.hasMany(ServiceGroup, { foreignKey: "serviceCatalogId" });
  ServiceGroup.belongsTo(ServiceCatalog, { foreignKey: "serviceCatalogId" });

  ServiceGroup.hasMany(Service, { foreignKey: "serviceGroupId" });
  Service.belongsTo(ServiceGroup, { foreignKey: "serviceGroupId" });

  User.hasMany(Service, { foreignKey: "createdBy" });
  Service.belongsTo(User, { foreignKey: "createdBy" });

  User.hasMany(Booking, { foreignKey: "createdBy" });
  Booking.belongsTo(User, { foreignKey: "createdBy" });

  User.hasMany(Booking, { foreignKey: "employeeId" });
  Booking.belongsTo(User, { foreignKey: "employeeId" });

  Booking.hasMany(BookingService, { foreignKey: "bookingId" });
  BookingService.belongsTo(Booking, { foreignKey: "bookingId" });

  Service.hasMany(BookingService, { foreignKey: "serviceId" });
  BookingService.belongsTo(Service, { foreignKey: "serviceId" });

  Service.hasMany(ServiceExtra, { foreignKey: "serviceId" });
  ServiceExtra.belongsTo(Service, { foreignKey: "serviceId" });

  User.hasMany(ServiceExtra, { foreignKey: "createdBy" });
  ServiceExtra.belongsTo(User, { foreignKey: "createdBy" });
}

export const models = {};
