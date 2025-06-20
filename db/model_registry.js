import { defineBookingService } from "../modules/booking-service/booking_service_model.js";
import { defineBooking } from "../modules/booking/bookig_model.js";
import { defineEmployeeService } from "../modules/employee_service/employee_service_model.js";
import { defineServiceCatalog } from "../modules/service-catalog/service_catalog_model.js";
import { defineServiceGroup } from "../modules/service-group/service_group_model.js";
import { defineServiceExtra } from "../modules/service-extra/service_extra_model.js";
import { defineService } from "../modules/service/service_model.js";
import { defineStudio } from "../modules/studio/studio_model.js";
import { defineUser } from "../modules/user/user_model.js";
import { sequelize } from "./sequelize.js";

export let User = null;
export let Studio = null;
export let ServiceCatalog = null;
export let ServiceGroup = null;
export let Service = null;
export let Booking = null;
export let BookingService = null;
export let EmployeeService = null;
export let ServiceExtra = null;

export function registerModels() {
  User = defineUser(sequelize);
  Studio = defineStudio(sequelize);
  ServiceCatalog = defineServiceCatalog(sequelize);
  ServiceGroup = defineServiceGroup(sequelize);
  Service = defineService(sequelize);
  Booking = defineBooking(sequelize);
  BookingService = defineBookingService(sequelize);
  EmployeeService = defineEmployeeService(sequelize);
  ServiceExtra = defineServiceExtra(sequelize);

  // Associations
  User.hasMany(Studio, { foreignKey: "createdBy" });
  Studio.belongsTo(User, { foreignKey: "createdBy" });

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

  Service.hasMany(EmployeeService, { foreignKey: "serviceId" });
  EmployeeService.belongsTo(Service, { foreignKey: "serviceId" });

  User.hasMany(EmployeeService, { foreignKey: "employeeId" });
  EmployeeService.belongsTo(User, { foreignKey: "employeeId" });

  Service.hasMany(ServiceExtra, { foreignKey: "serviceId" });
  ServiceExtra.belongsTo(Service, { foreignKey: "serviceId" });

  User.hasMany(ServiceExtra, { foreignKey: "createdBy" });
  ServiceExtra.belongsTo(User, { foreignKey: "createdBy" });
}
