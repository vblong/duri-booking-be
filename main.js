import "./env.js";
import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import { initializeDatabase } from "./db/db.js";

import { router as authRoutes } from "./routes/auth_routes.js";
import { router as serviceRoutes } from "./modules/services/service_routes.js";
import { router as bookingRoutes } from "./routes/booking_routes.js";
import { router as serviceCatalogRoutes } from "./modules/service-catalogs/services_catalog_routes.js";
import { router as serviceGroupRoutes } from "./modules/service-groups/service-groups_routes.js";

const DEFAULT_PORT = 3000;

// Initialize Express App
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

console.log("Args:", process.argv);

app.get("/helloworld", async (req, res) => {
  return res.status(200).json({ message: "Helloworld v1" });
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

// Sync Database and Start Server
app.listen(port, "127.0.0.1", async () => {
  await initializeDatabase();
  console.log(`Server is running on http://127.0.0.1:${port}`);
});
