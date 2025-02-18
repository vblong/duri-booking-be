const express = require("express");
const router = express.Router();
const {
  authenticateToken,
  authorizeRoles,
} = require("../helper/authentication");
const { pool } = require("../db/db");
const upload = require("../helper/fileUpload");
const { uploadsFolder } = require("../environment");
const fs = require("fs");

// Services CRUD Get All
router.get(
  "/services",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const [services] = await pool.execute("SELECT * FROM services");
      res.json(services);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Get by ID
router.get(
  "/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;
      const [rows] = await pool.execute("SELECT * FROM services WHERE id = ?", [
        id,
      ]);
      if (rows.length === 0)
        return res.status(404).json({ error: "Service not found" });
      res.json(rows[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Get by category id
router.post(
  "/get-services-by-category",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { categoryId } = req.body;
      const [rows] = await pool.execute(
        "SELECT * FROM services WHERE categoryId = ?",
        [categoryId]
      );
      // if (rows.length === 0)
      //   return res.status(404).json({ error: "Service not found" });
      res.json(rows[0] ?? []);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Create
router.post(
  "/services",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  upload.single("image"),
  async (req, res) => {
    try {
      const {
        name,
        description,
        price,
        duration,
        type,
        parentServiceId,
        categoryId,
      } = req.body;
      const userId = req.user.id;
      const image = req.file ? `/uploads/${req.file.filename}` : null;

      const [result] = await pool.execute(
        "INSERT INTO services (id, name, description, image, price, duration, type, parentServiceId, categoryId, createdAt, updatedAt, createdBy) VALUES (UUID(), ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW(), ?)",
        [
          name,
          description,
          image,
          price,
          duration,
          type,
          parentServiceId || null,
          categoryId,
          userId,
        ]
      );
      res.status(201).json({
        id: result.insertId,
        name,
        description,
        image,
        price,
        duration,
        type,
        parentServiceId,
        categoryId,
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

router.put(
  "/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  upload.single("image"),
  async (req, res) => {
    try {
      const { id } = req.params;
      const {
        name,
        description,
        price,
        duration,
        type,
        parentServiceId,
        categoryId,
      } = req.body;
      const image = req.file ? `/uploads/${req.file.filename}` : null;

      // Retrieve the current image to delete it if updated
      const [rows] = await pool.execute(
        "SELECT image FROM services WHERE id = ?",
        [id]
      );
      if (rows.length === 0)
        return res.status(404).json({ error: "Service not found" });
      const currentImage = rows[0].image;

      if (currentImage && image !== currentImage) {
        // const imagePath = path.resolve(__dirname, currentImage);
        const imagePath = `${uploadsFolder}\\${currentImage}`;
        fs.unlink(imagePath, (err) => {
          if (err) console.error("Error deleting old image:", err.message);
        });
      }

      const [result] = await pool.execute(
        "UPDATE services SET name = ?, description = ?, image = ?, price = ?, duration = ?, type = ?, parentServiceId = ?, categoryId = ?, updatedAt = NOW() WHERE id = ?",
        [
          name,
          description,
          image,
          price,
          duration,
          type,
          parentServiceId || null,
          categoryId,
          id,
        ]
      );

      if (result.affectedRows === 0)
        return res.status(404).json({ error: "Service not found" });
      res.json({ message: "Service updated successfully" });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

router.delete(
  "/services/:id",
  authenticateToken,
  authorizeRoles(["admin", "manager"]),
  async (req, res) => {
    try {
      const { id } = req.params;

      // Retrieve the current image to delete it
      const [rows] = await pool.execute(
        "SELECT image FROM services WHERE id = ?",
        [id]
      );
      if (rows.length === 0)
        return res.status(404).json({ error: "Service not found" });
      const currentImage = rows[0].image;

      if (currentImage) {
        const imagePath = `${uploadsFolder}\\${currentImage}`;
        fs.unlink(imagePath, (err) => {
          if (err) console.error("Error deleting image:", err.message);
        });
      }

      const [result] = await pool.execute("DELETE FROM services WHERE id = ?", [
        id,
      ]);
      if (result.affectedRows === 0)
        return res.status(404).json({ error: "Service not found" });
      res.json({ message: "Service deleted successfully" });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

router.post("/services/get-by-studio", async (req, res) => {
  try {
    const { studioId } = req.body;
    if (!studioId) {
      return res.status(400).json({ error: "studioId is required" });
    }

    const results = [];
    const [services] = await pool.execute(
      `
      SELECT s.* FROM service s
      JOIN servicegroup sg ON s.serviceGroupId = sg.id
      JOIN servicecatalog sc ON sg.serviceCatalogId = sc.id
      WHERE sc.studioId = ?
    `,
      [studioId]
    );
    const [serviceGroups] = await pool.execute(
      `
      SELECT sg.* FROM servicegroup sg      
      JOIN servicecatalog sc ON sg.serviceCatalogId = sc.id
      WHERE sc.studioId = ?
    `,
      [studioId]
    );

    const [serviceCatalogs] = await pool.execute(
      `SELECT * FROM servicecatalog sc WHERE sc.studioId = ?`,
      [studioId]
    );
    if (services.length === 0) {
      return res.status(404).json({ message: "No services found" });
    }

    serviceCatalogs.forEach((serviceCatalog) => {
      results.push({
        ...serviceCatalog,
        serviceGroups: serviceGroups
          .filter((e) => e.serviceCatalogId === serviceCatalog?.id)
          .map((serviceGroup) => {
            return {
              ...serviceGroup,
              services: services.filter(
                (g) => g.serviceGroupId === serviceGroup?.id
              ),
            };
          }),
      });
    });
    return res.status(200).json({ results });
  } catch (error) {
    console.log("Get by studio error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

async function getServiceGroupByServiceCatalogId(serviceCatalogId) {}
module.exports = router;
