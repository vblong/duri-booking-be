import "./env.js"; // Make sure this line is always at the top
import bodyParser from "body-parser";
import cors from "cors";
import express from "express";
import { initializeDatabase } from "./db/db.js";

import { registerModels } from "./db/model_registry.js";
import { runMigrations, syncDB } from "./db/sequelize.js";
import { router as bookingTypeRoutes } from "./modules/booking-type/booking-type.routes.js";
import { router as paymentMetadataRoutes } from "./modules/payment_metadata/payment_metadata.routes.js";
import { router as paymentStudioRoutes } from "./modules/payment_studio/payment_studio.routes.js";
import { router as paymentTypeRoutes } from "./modules/payment_type/payment_type.routes.js";
import { router as serviceCatalogRoutes } from "./modules/service-catalog/services_catalog_routes.js";
import { router as serviceEmployeesRoutes } from "./modules/service-employee/service-employee.routes.js";
import { router as serviceExtraRoutes } from "./modules/service-extra/service_extra.routes.js";
import { router as serviceGroupRoutes } from "./modules/service-group/service-groups_routes.js";
import { router as serviceRoutes } from "./modules/service/service_routes.js";
import { router as studioEmployeeWorkingTime } from "./modules/studio-employee-working-time/studio-employee-working-time.routes.js";
import { router as studioEmployeeRoutes } from "./modules/studio-employee/studio-employee.routes.js";
import { router as studioRoutes } from "./modules/studio/studio_routes.js";
import { router as studioSettingsRoutes } from "./src/modules/studio-settings/studio-settings.routes.js";
import { router as authRoutes } from "./src/modules/auth/auth_routes.js";
import { router as bookingRoutes } from "./routes/booking_routes.js";
// import { router as paymentProviderPaypalRoutes } from "./modules/payment_provider_paypal/payment_provider_paypal.js";
import { DependencyManager } from "./helper/dependency-injector/container.js";
import { router as userRoutes } from "./modules/user/user_routes.js";
import { router as userTokenRoutes } from "./src/modules/user-token/user-token.routes.js";
import { router as roleRoutes } from "./src/modules/role/role.routes.js";
import { router as userRoleRoutes } from "./src/modules/user-role/user-role.routes.js";
// import { client } from "./modules/payment_provider_paypal/payment_provider_paypal.js";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import { router as serviceExtraEmployeeRoutes } from "./modules/service-extra-employee/service-extra-employee.routes.js";
import { DependencyManagerV2 } from "./src/modules/core/dependency-injector/dependency-manager-v2.js";

// Initialize Express App
const DEFAULT_PORT = 3000;
const app = express();
const port = process.env.PORT || DEFAULT_PORT;

// Middleware
app.use(bodyParser.json());
app.use(cors());
app.use("/uploads", express.static("uploads"));

// Routes
app.use(authRoutes);
app.use(serviceRoutes);
app.use(bookingRoutes);
app.use(serviceCatalogRoutes);
app.use(serviceGroupRoutes);
app.use(serviceExtraRoutes);
app.use(serviceExtraEmployeeRoutes);
app.use(serviceEmployeesRoutes);
app.use(studioRoutes);
app.use(studioSettingsRoutes);
app.use(studioEmployeeRoutes);
app.use(studioEmployeeWorkingTime);
app.use(bookingTypeRoutes);
app.use(paymentTypeRoutes);
app.use(paymentMetadataRoutes);
app.use(paymentStudioRoutes);
// app.use(paymentProviderPaypalRoutes);
app.use(roleRoutes);
app.use(userRoutes);
app.use(userTokenRoutes);
app.use(userRoleRoutes);

console.log("Args:", process.argv);

// Database
registerModels();
syncDB();

// Configure dayjs
dayjs.extend(customParseFormat);

// Dependency injection
export const diManager = new DependencyManager();
diManager.initialRegister();

export const diManagerV2 = new DependencyManagerV2();
diManagerV2.initialRegister();

// EXPRESS
app.get("/helloworld", async (req, res) => {
  const DBString2Date = (timeString) => {
    const [datePart, timePart] = timeString.split(" ");
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute] = timePart.split(":").map(Number);
    // month - 1 because months are zero-indexed in JS Date
    console.log(day, month, year, hour, minute);
    const date = new Date(year, month - 1, day, hour, minute);
    return date;
  };

  const a = DBString2Date("2025-10-29 12:32");
  return res.status(200).json({
    message: "Helloworld v1",
    strToEmailTime: dayjs(a, "YYYY-MM-DD HH:mm").format("DD.MM.YYYY HH:mm"),
    toTimeString: a.toTimeString(),
    getHours: a.getHours(),
    getUTCHours: a.getUTCHours(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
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

try {
  await runMigrations();

  // Sync Database and Start Server
  app.listen(port, "127.0.0.1", async () => {
    await initializeDatabase(); // todo deprecated this
    console.log(`Server is running on http://127.0.0.1:${port}`);
  });
} catch (err) {
  console.error(`Failed to start Duri Booking`, err);
}
