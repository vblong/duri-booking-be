import "./env.js"; // Make sure this line is always at the top
import "./helper/install_process_safety.js"; // keep this second: logs unhandled rejections instead of exiting
import bodyParser from "body-parser";
import cors from "cors";
import express from "express";
import { initializeDatabase } from "./db/db.js";
import { registerModels } from "./db/model_registry.js";
import { runMigrations, syncDB } from "./db/sequelize.js";
import { router as paymentMetadataRoutes } from "./modules/payment_metadata/payment_metadata.routes.js";
import { router as paymentStudioRoutes } from "./modules/payment_studio/payment_studio.routes.js";
import { router as paymentTypeRoutes } from "./modules/payment_type/payment_type.routes.js";

import { studioEmployeeRoutes } from "./src/modules/studio/studio-employee/studio-employee.routes.js";
import { router as studioSettingsRoutes } from "./src/modules/studio-settings/studio-settings.routes.js";
import { router as authRoutes } from "./src/modules/auth/auth_routes.js";
import { router as bookingRoutes } from "./src/modules/booking/booking_routes.js";
// import { router as paymentProviderPaypalRoutes } from "./modules/payment_provider_paypal/payment_provider_paypal.js";
import { DependencyManager } from "./helper/dependency-injector/container.js";
import { router as userRoutes } from "./modules/user/user_routes.js";
import { router as userTokenRoutes } from "./src/modules/user-token/user-token.routes.js";
import { router as roleRoutes } from "./src/modules/role/role.routes.js";
import { router as userRoleRoutes } from "./src/modules/user-role/user-role.routes.js";
import { router as subscriptionPlanRoutes } from "./src/modules/subscription-plan/subscription-plan.routes.js";
import { router as subscriptionUserRoutes } from "./src/modules/subscription-user/subscription-user.routes.js";
import { router as billingRoutes } from "./src/modules/payments/payment.routes.js";
import { router as generalRoutes } from "./src/modules/general-operation/general-operation.routes.js";
// import { client } from "./modules/payment_provider_paypal/payment_provider_paypal.js";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import { router as serviceExtraEmployeeRoutes } from "./src/modules/studio/service-extra-employee/service-extra-employee.routes.js";
import { DependencyManagerV2 } from "./src/modules/core/dependency-injector/dependency-manager-v2.js";
import { subscriptionUserHistoryRoutes } from "./src/modules/subscription-user-history/subscription-user-history.routes.js";
import { resourceRoutes } from "./src/modules/resource/resource.routes.js";
import { serviceResourceRoutes } from "./src/modules/resource/service-resource/service-resource.routes.js";
import { registerEventListeners } from "./src/modules/events/event-bootstrap.js";
import { initTranslation } from "./src/modules/translation/translate.service.js";
import { notificationPreferencesRoutes } from "./src/modules/notification-preferences/notification-preferences.routes.js";
import { waitListRoutes } from "./src/modules/wait-list/wait-list.routes.js";
import { customerProfileRoutes } from "./src/modules/customers/customer-profile/customer-profile.routes.js";
import { customerTagRoutes } from "./src/modules/customers/customer-tag/customer-tag.routes.js";
import { customerTagMapRoutes } from "./src/modules/customers/customer-tag/customer-tag-map.routes.js";
import { customerRoutes } from "./src/modules/customers/customer/customer.routes.js";
import { initCrons } from "./src/modules/cron-job/resync-profile.js";
import { analyticsRoutes } from "./src/modules/analytics/analytics.routes.js";
import { initRoles } from "./src/modules/core/app-initializatiers/role-initializer.js";
import { subscriptionUserInvoiceRoutes } from "./src/modules/subscription-user-invoice/subscription-user-invoice.routes.js";
import { studioEmployeeImageRoutes } from "./src/modules/studio-employee-image/studio-employee-image.routes.js";
import { studioRoleRoutes } from "./src/modules/studio-role/studio-role.routes.js";
import cookieParser from "cookie-parser";
import { studioEmployeeWorkingTimeRoutes } from "./src/modules/studio-employee-working-time/studio-employee-working-time.routes.js";
import { studioRoutes } from "./src/modules/studio/studio_routes.js";
import { bookingTypeRoutes } from "./src/modules/booking-type/booking-type.routes.js";
import { serviceEmployeeRoutes } from "./src/modules/studio/service-employee/service-employee.routes.js";
import { serviceCatalogsRoutes } from "./src/modules/service/service-catalog/services_catalog_routes.js";
import { serviceGroupRoutes } from "./src/modules/service/service-group/service-groups_routes.js";
import { serviceExtraRoutes } from "./src/modules/service/service-extra/service_extra.routes.js";
import { serviceRoutes } from "./src/modules/service/service/service_routes.js";
import { invalidJsonHandler } from "./src/modules/middlewares/invalid-json-handler.js";

// Initialize Express App
const DEFAULT_PORT = 3000;
const app = express();
const port = process.env.PORT || DEFAULT_PORT;

app.use("/api/stripe/webhook", express.raw({ type: "application/json" }));

// Middleware
// cors must run before the body parser so that 400 responses still carry CORS headers
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(bodyParser.json());
app.use(invalidJsonHandler);
app.use("/uploads", express.static("uploads"));

// Routes
app.use(authRoutes);
app.use(serviceRoutes);
app.use(bookingRoutes);
app.use(serviceCatalogsRoutes);
app.use(serviceGroupRoutes);
app.use(serviceExtraRoutes);
app.use(serviceEmployeeRoutes);
app.use(serviceExtraEmployeeRoutes);
app.use(studioRoutes);
app.use(studioSettingsRoutes);
app.use(studioEmployeeRoutes);
app.use(studioEmployeeWorkingTimeRoutes);
app.use(studioEmployeeImageRoutes);
app.use(studioRoleRoutes);
app.use(bookingTypeRoutes);
app.use(paymentTypeRoutes);
app.use(paymentMetadataRoutes);
app.use(paymentStudioRoutes);
// app.use(paymentProviderPaypalRoutes);
app.use(roleRoutes);
app.use(userRoutes);
app.use(userTokenRoutes);
app.use(userRoleRoutes);
app.use(subscriptionPlanRoutes);
app.use(subscriptionUserRoutes);
app.use(subscriptionUserHistoryRoutes);
app.use(subscriptionUserInvoiceRoutes);
app.use(billingRoutes);
app.use(generalRoutes);
app.use(resourceRoutes);
app.use(serviceResourceRoutes);
app.use(notificationPreferencesRoutes);
app.use(waitListRoutes);
app.use(customerRoutes);
app.use(customerProfileRoutes);
app.use(customerTagRoutes);
app.use(customerTagMapRoutes);
app.use(analyticsRoutes);

console.log("Args:", process.argv);

// Database
registerModels();
// Fire-and-forget as before, but a failure must still stop the process: the global
// unhandledRejection handler would otherwise let a half initialised server run on.
syncDB().catch((err) => {
  console.error("Database sync failed, stopping", err);
  process.exit(1);
});

// Configure dayjs
dayjs.extend(customParseFormat);

// Dependency injection
export const diManager = new DependencyManager();
diManager.initialRegister();

export const diManagerV2 = new DependencyManagerV2();
diManagerV2.initialRegister();

// EXPRESS
app.get("/helloworld", async (req, res) => {
  return res.json({ fail: "done" });
});

// Example: User CRUD
app.get("/users", async (req, res) => {
  try {
    const [users] = await pool.execute("SELECT * FROM users");
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// const ADDR = "0.0.0.0";
const ADDR = "127.0.0.1";

try {
  await runMigrations();

  // Sync Database and Start Server
  app.listen(port, ADDR, async () => {
    // A server that could not finish starting (no event listeners, no crons, no roles)
    // must stop, not run on half initialised: the global unhandledRejection handler
    // would otherwise hide the failure.
    try {
      await initializeDatabase(); // todo deprecated this

      registerEventListeners();

      initTranslation();

      initCrons();

      await initRoles();

      console.log(`Server is running on http://${ADDR}:${port}`);
    } catch (err) {
      console.error("Failed to finish starting Duri Booking, stopping", err);
      process.exit(1);
    }
  });
} catch (err) {
  console.error(`Failed to start Duri Booking`, err);
}

export function getRoutes() {
  const routes = [];

  app._router.stack.forEach((middleware) => {
    if (middleware.route) {
      // Direct routes
      const path = middleware.route.path;
      const methods = Object.keys(middleware.route.methods)
        .join(",")
        .toUpperCase();
      routes.push({ path, methods });
    } else if (middleware.name === "router" && middleware.handle.stack) {
      // Router middleware
      middleware.handle.stack.forEach((handler) => {
        if (handler.route) {
          const path = handler.route.path;
          const methods = Object.keys(handler.route.methods)
            .join(",")
            .toUpperCase();
          routes.push({ path, methods });
        }
      });
    }
  });

  return routes;
}
