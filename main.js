require("dotenv").config({
  path: "./.env",
  override: true,
});
// Required Dependencies
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const DEFAULT_PORT = 3000;
const { initializeDatabase } = require("./db/db");

// Initialize Express App
const app = express();
const port = process.env.PORT || DEFAULT_PORT;

// Middleware
app.use(bodyParser.json());
app.use(cors());
app.use("/uploads", express.static("uploads"));

// Routes
// app.use(require("./routes/category_routes"));
app.use(require("./routes/auth_routes"));
app.use(require("./routes/service_routes"));
app.use(require("./routes/booking_routes"));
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
console.log("oh yearh");
// Sync Database and Start Server
app.listen(port, "127.0.0.1", async () => {
  await initializeDatabase();
  console.log(`Server is running on http://127.0.0.1:${port}`);
});
