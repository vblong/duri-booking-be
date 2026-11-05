// const express = require("express");
// const router = express.Router();
// const {
//   authenticateToken,
//   authorizeRoles,
// } = require("../helper/authentication");
// const { pool } = require("../db/db");
// const upload = require("../helper/fileUpload");
// const { uploadsFolder } = require("../environment");
// const fs = require("fs");
// const { v4: uuidv4 } = require("uuid");

// // Categories CRUD GET
// router.get(
//   "/categories",
//   authenticateToken,
//   authorizeRoles(["admin", "manager"]),
//   async (req, res) => {
//     try {
//       const [categories] = await pool.execute("SELECT * FROM categories");
//       res.json(categories);
//     } catch (error) {
//       res.status(500).json({ error: error.message });
//     }
//   }
// );

// router.get(
//   "/categories/:id",
//   authenticateToken,
//   authorizeRoles(["admin", "mod"]),
//   async (req, res) => {
//     try {
//       const { id } = req.params;
//       const [rows] = await pool.execute(
//         "SELECT * FROM categories WHERE id = ?",
//         [id]
//       );
//       if (rows.length === 0)
//         return res.status(404).json({ error: "Category not found" });
//       res.json(rows[0]);
//     } catch (error) {
//       res.status(500).json({ error: error.message });
//     }
//   }
// );

// // POST Category with Image Upload
// router.post(
//   "/categories",
//   authenticateToken,
//   authorizeRoles(["admin", "mod"]),
//   upload.single("image"),
//   async (req, res) => {
//     try {
//       const { name, description } = req.body;
//       const image = req.file ? `uploads/${req.file.filename}` : null;
//       const userId = req.user.id;
//       const generatedId = uuidv4();
//       const result = await pool.execute(
//         "INSERT INTO categories (id, name, description, image, createdAt, updatedAt, createdBy, studioId) VALUES (?, ?, ?, ?, NOW(), NOW(), ?, ?)",
//         [
//           generatedId,
//           name,
//           description,
//           image,
//           userId,
//           "000000000000000000000000000000000000", //TODO
//         ]
//       );

//       const [rows] = await pool.execute(
//         `SELECT * FROM CATEGORIES WHERE id = ?`,
//         [generatedId]
//       );

//       res.status(201).json(rows[0]);
//     } catch (error) {
//       res.status(400).json({ error: error.message });
//     }
//   }
// );

// // PUT Category with Image Upload
// router.put(
//   "/categories/:id",
//   authenticateToken,
//   authorizeRoles(["admin", "mod"]),
//   upload.single("image"),
//   async (req, res) => {
//     try {
//       const { id } = req.params;
//       const { name, description } = req.body;
//       let image = req.file ? `uploads/${req.file.filename}` : null;
//       // Retrieve the current image to delete it if updated
//       const [rows] = await pool.execute(
//         "SELECT image FROM categories WHERE id = ?",
//         [id]
//       );
//       if (rows.length === 0)
//         return res.status(404).json({ error: "Category not found" });
//       // Delete old image
//       const currentImage = rows[0].image;
//       if (image === null) image = currentImage;
//       if (currentImage && image !== currentImage) {
//         // const imagePath = path.resolve(__dirname, currentImage);
//         const imagePath = `${uploadsFolder}\\${currentImage}`;

//         fs.unlink(imagePath, (err) => {
//           if (err) console.error("Error deleting old image:", err.message);
//         });
//       }
//       const [result] = await pool.execute(
//         "UPDATE categories SET name = ?, description = ?, image = ?, updatedAt = NOW() WHERE id = ?",
//         [name, description, image, id]
//       );
//       if (result.affectedRows === 0)
//         return res.status(404).json({ error: "Category not found" });

//       const [updatedRows] = await pool.execute(
//         `SELECT * FROM CATEGORIES WHERE id = ?`,
//         [id]
//       );

//       res.status(201).json(updatedRows[0]);

//       // res.json({ message: "Category updated successfully" });
//     } catch (error) {
//       res.status(400).json({ error: error.message });
//     }
//   }
// );

// router.delete(
//   "/categories/:id",
//   authenticateToken,
//   authorizeRoles(["admin", "mod"]),
//   async (req, res) => {
//     try {
//       const { id } = req.params;

//       // Retrieve the current image to delete it
//       const [rows] = await pool.execute(
//         "SELECT image FROM categories WHERE id = ?",
//         [id]
//       );
//       if (rows.length === 0)
//         return res.status(404).json({ error: "Category not found" });
//       const currentImage = rows[0].image;

//       if (currentImage) {
//         const imagePath = `${uploadsFolder}\\${currentImage}`;
//         fs.unlink(imagePath, (err) => {
//           if (err) console.error("Error deleting image:", err.message);
//         });
//       }

//       const [result] = await pool.execute(
//         "DELETE FROM categories WHERE id = ?",
//         [id]
//       );
//       if (result.affectedRows === 0)
//         return res.status(404).json({ error: "Category not found" });
//       res.json({ message: "Category deleted successfully" });
//     } catch (error) {
//       res.status(500).json({ error: error.message });
//     }
//   }
// );

// module.exports = router;
