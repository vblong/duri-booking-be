import { DiToken } from "../../../../modules/core/service-token.js";
import { MailSenderService } from "../../../../modules/mail-sender/mail-sender.service.js";
import { AnalyticsService } from "../../analytics/analytics.service.js";
import { AuthService } from "../../auth/auth.service.js";
import { BookingTypeService } from "../../booking-type/booking-type.service.js";
import { CustomerProfileService } from "../../customers/customer-profile/customer-profile.service.js";
import { CustomerTagMapService } from "../../customers/customer-tag/customer-tag-map.service.js";
import { CustomerTagService } from "../../customers/customer-tag/customer-tag.service.js";
import { CustomerService } from "../../customers/customer/customer.service.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { NotificationPreferencesService } from "../../notification-preferences/notification-preferences.service.js";
import { StripeService } from "../../payments/stripe/stripe.js";
import { RoleService } from "../../role/role.service.js";
import { ServiceResourceService } from "../../resource/service-resource/service-resource.service.js";
import { StudioEmployeeImageService } from "../../studio-employee-image/studio-employee-image.service.js";
import { StudioEmployeeWorkingTimeService } from "../../studio-employee-working-time/studio-employee-working-time.service.js";
import { StudioRoleService } from "../../studio-role/studio-role.service.js";
import { StudioSettingsService } from "../../studio-settings/studio-settings.service.js";
import { ServiceEmployeeService } from "../../studio/service-employee/service-employee.service.js";
import { ServiceExtraEmployeeService } from "../../studio/service-extra-employee/service-extra-employee.service.js";
import { StudioEmployeeService } from "../../studio/studio-employee/studio-employee.service.js";
import { StudioService } from "../../studio/studio_service.js";
import { SubscriptionPlanService } from "../../subscription-plan/subscription-plan.service.js";
import { SubscriptionUserHistoryService } from "../../subscription-user-history/subscription-user-history.service.js";
import { SubscriptionUserInvoiceService } from "../../subscription-user-invoice/subscription-user-invoice.service.js";
import { SubscriptionUserService } from "../../subscription-user/subscription-user.service.js";
import { SupportAccessService } from "../../support-access/support-access.service.js";
import { UserRoleService } from "../../user-role/user-role.service.js";
import { UserTokenService } from "../../user-token/user-token.service.js";
import { WaitListServiceService } from "../../wait-list-services/wait-list-service.service.js";
import { WaitListService } from "../../wait-list/wait-list.service.js";
import { ServiceCatalogService } from "../../service/service-catalog/service_catalog_service.js";
import { ServiceGroupService } from "../../service/service-group/service-groups_service.js";
import { ServiceExtraService } from "../../service/service-extra/service_extra.service.js";
import { ServiceService } from "../../service/service/service_service.js";
import { BookingServiceService } from "../../booking/booking-service/booking_service_service.js";
import { BookingManagementService } from "../../booking/booking_service.js";

type Constructor<T> = new (...args: any[]) => T;

export class DependencyManagerV2 {
  private readonly services = new Map<string, any>();

  constructor() {
    this.initialRegister();
  }

  private initialRegister() {
    this.register(DiToken.Auth, AuthService);
    this.register(DiToken.BOOKING, BookingManagementService);
    this.register(DiToken.BOOKING_TYPE, BookingTypeService);
    this.register(DiToken.BOOKING_SERVICE_SERVICE, BookingServiceService);
    this.register(DiToken.ROLE, RoleService);
    this.register(DiToken.USER_TOKEN, UserTokenService);
    this.register(DiToken.USER_ROLE, UserRoleService);
    this.register(DiToken.MAIL_SENDER, MailSenderService);
    this.register(DiToken.STUDIO_SETTING, StudioSettingsService);
    this.register(DiToken.STUDIO, StudioService);
    this.register(DiToken.StudioEmployeeImage, StudioEmployeeImageService);
    this.register(
      DiToken.StudioEmployeeWorkingTime,
      StudioEmployeeWorkingTimeService,
    );

    // Service catalog/group/service/extra
    this.register(DiToken.SERVICE_CATALOG, ServiceCatalogService);
    this.register(DiToken.SERVICE_GROUP, ServiceGroupService);
    this.register(DiToken.SERVICE, ServiceService);
    this.register(DiToken.SERVICE_EXTRA, ServiceExtraService);

    this.register(DiToken.SERVICE_EMPLOYEE, ServiceEmployeeService);
    this.register(DiToken.SERVICE_EXTRA_EMPLOYEE, ServiceExtraEmployeeService);
    this.register(DiToken.STUDIO_EMPLOYEE, StudioEmployeeService);
    this.register(DiToken.STUDIO_ROLE, StudioRoleService);
    this.register(DiToken.SUPPORT_ACCESS, SupportAccessService);
    this.register(DiToken.SUBSCRIPTION_PLAN, SubscriptionPlanService);
    this.register(DiToken.SUBSCRIPTION_USER, SubscriptionUserService);
    this.register(
      DiToken.SUBSCRIPTION_USER_HISTORY,
      SubscriptionUserHistoryService,
    );
    this.register(
      DiToken.SubscriptionUserInvoice,
      SubscriptionUserInvoiceService,
    );
    this.register(DiToken.STRIPE, StripeService);
    this.register(DiToken.SERVICE_RESOURCE, ServiceResourceService);
    this.register(DiToken.EVENT_BUS, EventBusService);
    this.register(
      DiToken.NOTIFICATION_PREFERENCES,
      NotificationPreferencesService,
    );
    this.register(DiToken.WaitList, WaitListService);
    this.register(DiToken.WAIT_LIST_SERVICE, WaitListServiceService);
    this.register(DiToken.CUSTOMER, CustomerService);
    this.register(DiToken.CUSTOMER_PROFILE, CustomerProfileService);
    this.register(DiToken.CUSTOMER_TAG, CustomerTagService);
    this.register(DiToken.CUSTOMER_TAG_MAP, CustomerTagMapService);
    this.register(DiToken.Analytics, AnalyticsService);
  }

  register<T>(token: string, clazz: Constructor<T>) {
    this.services.set(token, new clazz());
  }

  get<T>(token: string) {
    const service = this.services.get(token);
    if (!service) throw new Error(`Service ${token} not registered`);
    return service;
  }
}
