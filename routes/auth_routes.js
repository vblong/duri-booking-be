const express = require("express");
const router = express.Router();
const { authenticateToken, SECRET_KEY } = require("../helper/authentication");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const { pool } = require("../db/db");
// Helper functions
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    SECRET_KEY,
    {
      expiresIn: "168h",
    }
  );
};

router.post("/register", async (req, res) => {
  try {
    const AVAILABLE_ROLES = ["admin", "customer", "employee", "manager"];
    const { name, email, password, role } = req.body;
    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;
    const [result] = await pool.execute(
      "INSERT INTO user (id, name, email, password, role, createdAt, updatedAt) VALUES (UUID(), ?, ?, ?, ?, NOW(), NOW())",
      [
        name,
        email,
        hashedPassword,
        AVAILABLE_ROLES.includes(role) ? role : "customer",
      ]
    );
    res.status(201).json({ id: result.insertId, name, email, role });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await pool.execute("SELECT * FROM user WHERE email = ?", [
      email,
    ]);
    const user = rows[0];
    if (
      !user ||
      (user.password && !(await bcrypt.compare(password, user.password)))
    ) {
      return res.status(401).send("Invalid Credentials");
    }
    const token = generateToken(user);
    res.json({ token });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Get user details
router.get("/me", authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.execute(`SELECT * FROM user WHERE id = ?`, [
      req.user.id,
    ]);
    const user = rows[0];

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: "Database error", error });
  }
});

module.exports = router;
