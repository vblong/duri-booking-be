const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const SECRET_KEY = "your_secret_key";

const authenticateToken = (req, res, next) => {
  let token = req.headers["authorization"];
  if (!token) {
    return res.status(401).json({ message: "Access token required" });
  }

  // Check if token starts with 'Bearer ' and remove the prefix if it does
  if (token.startsWith("Bearer ")) {
    token = token.slice(7).trim(); // Remove the 'Bearer ' prefix
    const parts = token.split(" ");
    token = parts[0];
  }

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      return res.status(403).json({ message: "Invalid token" });
    }
    req.user = user;
    next();
  });
};

// Middleware to check for roles
const authorizeRoles = (allowedRoles) => {
  return (req, res, next) => {
    const userRole = req.user?.role;

    if (!userRole) {
      return res
        .status(403)
        .json({ message: "User role not found in the token" });
    }

    if (!allowedRoles.includes(userRole)) {
      return res
        .status(403)
        .json({ message: "Access denied: insufficient permissions" });
    }

    next(); // Role is valid, proceed to the next middleware/route handler
  };
};

module.exports = { authenticateToken, authorizeRoles, SECRET_KEY }; // Export the authentication function
