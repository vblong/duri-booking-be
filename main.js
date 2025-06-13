import dotenv from "dotenv";
// dotenv.config({
//   path: "./.env",
//   override: true,
// });

console.log("log something", process.env.ENVIRONMENT_NAME);
console.log("log something", process.env.CLIENT_URL);
import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import { initializeDatabase } from "./db/db.js";

import { router as authRoutes } from "./routes/auth_routes.js";
import { router as serviceRoutes } from "./routes/service_routes.js";
import { router as bookingRoutes } from "./routes/booking_routes.js";

const DEFAULT_PORT = 3000;

// Initialize Express App
const app = express();
const port = process.env.PORT || DEFAULT_PORT;

// Middleware
app.use(bodyParser.json());
app.use(cors());
app.use("/uploads", express.static("uploads"));

// Routes
// app.use(require("./routes/category_routes"));
app.use(authRoutes);
app.use(serviceRoutes);
app.use(bookingRoutes);
// app.use(require("./routes/paypal_routes"));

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
