import mysql from "mysql2/promise";

console.log(`Connect DB at environment ${process.env.ENVIRONMENT_NAME}`);
export const pool = mysql.createPool({
  host: process.env.DB_HOST, // Replace with your MySQL host
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER, // Replace with your MySQL username
  password: process.env.DB_PASSWORD, // Replace with your MySQL password
  database: process.env.DB_NAME, // Replace with your MySQL database name
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: "Z", // serialize Date parameters as UTC, same as Sequelize
  typeCast: function (field, next) {
    if (field.type === "DATETIME" || field.type === "TIMESTAMP") {
      return field.string(); // Return as a string instead of a Date object
    }
    return next();
  },
});

// TIMESTAMP columns are converted with the session timezone. Sequelize sets +00:00 for
// its own connections; do the same here so raw queries never depend on the server setting.
pool.pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+00:00'", (err) => {
    if (err) console.error("Could not set DB session time zone", err);
  });
});

// Ensure the users table exists
export async function initializeDatabase() {
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS user (
        id CHAR(36) PRIMARY KEY,
        name VARCHAR(255),
        address VARCHAR(255),
        email VARCHAR(255) UNIQUE,
        phoneNumber VARCHAR(20),
        image VARCHAR(255),
        description TEXT,
        password VARCHAR(255),
        role ENUM('admin', 'customer', 'employee', 'manager') DEFAULT 'customer',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );
    `);
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS studio (
        id CHAR(36) PRIMARY KEY,
        name VARCHAR(255),
        description TEXT,
        street VARCHAR(255),
        streetNumber VARCHAR(50),
        postalCode VARCHAR(20),
        email VARCHAR(255) UNIQUE,
        phone VARCHAR(50),
        image TEXT,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        createdBy CHAR(36),
        FOREIGN KEY (createdBy) REFERENCES user(id)
      );
    `);

    await pool.execute(`
        CREATE TABLE IF NOT EXISTS serviceCatalog (
          id CHAR(36) PRIMARY KEY,
          name VARCHAR(255),          
          image VARCHAR(255),
          sortOrder INT DEFAULT 0,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          createdBy CHAR(36),
          FOREIGN KEY (createdBy) REFERENCES user(id),
          studioId CHAR(36),
          FOREIGN KEY (studioId) REFERENCES studio(id) ON DELETE SET NULL
        )  
      `);
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS serviceGroup (
          id CHAR(36) PRIMARY KEY,
          name VARCHAR(255),
          description TEXT,
          image VARCHAR(255),
          sortOrder INT DEFAULT 0,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          createdBy CHAR(36),
          FOREIGN KEY (createdBy) REFERENCES user(id),
          serviceCatalogId CHAR(36),
          FOREIGN KEY (serviceCatalogId) REFERENCES serviceCatalog(id) ON DELETE SET NULL
        )  
      `);
    await pool.execute(`
        CREATE TABLE IF NOT EXISTS service (
          id CHAR(36) PRIMARY KEY,
          name VARCHAR(255),
          description TEXT,
          price FLOAT,
          durationInMinutes INT,
          sortOrder INT DEFAULT 0,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          createdBy CHAR(36),
          FOREIGN KEY (createdBy) REFERENCES user(id),
          serviceGroupId CHAR(36),
          FOREIGN KEY (serviceGroupId) REFERENCES serviceGroup(id) ON DELETE SET NULL
        )  
      `);

    await pool.execute(`
          CREATE TABLE IF NOT EXISTS booking(
            id CHAR(36) PRIMARY KEY,
            customerId CHAR(36),
            customerName VARCHAR(255),
            customerEmail VARCHAR(255),
            customerPhone VARCHAR(20),
            customerNotes TEXT,
            bookingTime TIMESTAMP,
            bookingDurationInMinutes INT,
            bookingTotalPrice INT,
            paymentType VARCHAR(255),
            paymentStatus enum('open', 'pending', 'error', 'complete'),
            status enum('open', 'cancel') NOT NULL DEFAULT 'open',
            createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
            updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            createdBy CHAR(36),
            FOREIGN KEY (createdBy) REFERENCES user(id),
            employeeId CHAR(36),
            FOREIGN KEY (employeeId) REFERENCES user(id)
          )
      `);

    await pool.execute(`
          CREATE TABLE IF NOT EXISTS booking_service(
            id CHAR(36) PRIMARY KEY,
            bookingId CHAR(36),
            FOREIGN KEY (bookingId) REFERENCES booking(id) ON DELETE SET NULL,
            serviceId CHAR(36),
            FOREIGN KEY (serviceId) REFERENCES service(id) ON DELETE SET NULL
          )
      `);

    await pool.execute(`
          CREATE TABLE IF NOT EXISTS employee_service(
            id char(36) PRIMARY KEY,
            durationInMinutes INT,
            price INT NOT NULL,
            serviceId CHAR(36),
            FOREIGN KEY (serviceId) REFERENCES service(id) ON DELETE SET NULL,
            employeeId CHAR(36),
            FOREIGN KEY (employeeId) REFERENCES user(id) ON DELETE SET NULL
          )
        `);
    console.log("Database initialized");
  } catch (error) {
    console.error("Error initializing database:", error);
  }
}
