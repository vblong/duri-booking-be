import {
  DiToken,
  SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { MailSenderService } from "../../../../modules/mail-sender/mail-sender.service.js";
import { AnalyticsService } from "../../analytics/analytics.service.js";
import { AuthService } from "../../auth/auth.service.js";
import { CustomerProfileService } from "../../customers/customer-profile/customer-profile.service.js";
import { CustomerTagMapService } from "../../customers/customer-tag/customer-tag-map.service.js";
import { CustomerTagService } from "../../customers/customer-tag/customer-tag.service.js";
import { CustomerService } from "../../customers/customer/customer.service.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { NotificationPreferencesService } from "../../notification-preferences/notification-preferences.service.js";
import { StripeService } from "../../payments/stripe/stripe.js";
import { RoleService } from "../../role/role.service.js";
import { ServiceResourceService } from "../../service-resource/service-resource.service.js";
import { StudioSettingsService } from "../../studio-settings/studio-settings.service.js";
import { SubscriptionPlanService } from "../../subscription-plan/subscription-plan.service.js";
import { SubscriptionUserHistoryService } from "../../subscription-user-history/subscription-user-history.service.js";
import { SubscriptionUserInvoiceService } from "../../subscription-user-invoice/subscription-user-invoice.service.js";
import { SubscriptionUserService } from "../../subscription-user/subscription-user.service.js";
import { UserRoleService } from "../../user-role/user-role.service.js";
import { UserTokenService } from "../../user-token/user-token.service.js";
import { WaitListServiceService } from "../../wait-list-services/wait-list-service.service.js";
import { WaitListService } from "../../wait-list/wait-list.service.js";

type Constructor<T> = new (...args: any[]) => T;

export class DependencyManagerV2 {
  private readonly services = new Map<string, any>();

  constructor() {
    this.initialRegister();
  }

  private initialRegister() {
    this.register(DiToken.Auth, AuthService);
    this.register(SERVICE_TOKEN.ROLE, RoleService);
    this.register(SERVICE_TOKEN.USER_TOKEN, UserTokenService);
    this.register(SERVICE_TOKEN.USER_ROLE, UserRoleService);
    this.register(SERVICE_TOKEN.MAIL_SENDER, MailSenderService);
    this.register(SERVICE_TOKEN.STUDIO_SETTING, StudioSettingsService);
    this.register(SERVICE_TOKEN.SUBSCRIPTION_PLAN, SubscriptionPlanService);
    this.register(SERVICE_TOKEN.SUBSCRIPTION_USER, SubscriptionUserService);
    this.register(
      SERVICE_TOKEN.SUBSCRIPTION_USER_HISTORY,
      SubscriptionUserHistoryService,
    );
    this.register(
      DiToken.SubscriptionUserInvoice,
      SubscriptionUserInvoiceService,
    );
    this.register(SERVICE_TOKEN.STRIPE, StripeService);
    this.register(SERVICE_TOKEN.SERVICE_RESOURCE, ServiceResourceService);
    this.register(SERVICE_TOKEN.EVENT_BUS, EventBusService);
    this.register(
      SERVICE_TOKEN.NOTIFICATION_PREFERENCES,
      NotificationPreferencesService,
    );
    this.register(DiToken.WaitList, WaitListService);
    this.register(SERVICE_TOKEN.WAIT_LIST_SERVICE, WaitListServiceService);
    this.register(SERVICE_TOKEN.CUSTOMER, CustomerService);
    this.register(SERVICE_TOKEN.CUSTOMER_PROFILE, CustomerProfileService);
    this.register(SERVICE_TOKEN.CUSTOMER_TAG, CustomerTagService);
    this.register(SERVICE_TOKEN.CUSTOMER_TAG_MAP, CustomerTagMapService);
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
