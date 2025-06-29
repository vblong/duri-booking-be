import multer from "multer";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { promises as fs } from "fs";
// Configure Multer Storage
export const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "./uploads/");
  },
  filename: (req, file, cb) => {
    const uuid = uuidv4();
    let ext, filename;
    if (file.originalname) {
      ext = path.extname(file.originalname).toLowerCase(); // Keep original extension
      filename = `${uuid}${ext}`;
    } else {
      filename = null;
    }

    // Save the UUID on the request for later access in route
    req.fileUuid = uuid;

    cb(null, filename);
  },
});

// Multer File Filter
export const fileFilter = (req, file, cb) => {
  const fileTypes = /jpeg|jpg|png|gif/;
  const extname = fileTypes.test(path.extname(file.originalname).toLowerCase());
  const mimeType = fileTypes.test(file.mimetype);

  if (extname && mimeType) {
    return cb(null, true);
  }
  cb(new Error("Images only!"));
};

// Multer Upload Middleware
export const upload = multer({
  storage,
  fileFilter,
});

export async function deleteFile(filename) {
  const filePath = path.join("./uploads", filename);
  console.log("deleting file", filePath);
  try {
    await fs.access(filePath); // Check if file exists
    await fs.unlink(filePath); // Delete the file
    console.log(`Deleted file: ${filePath}`);
  } catch (err) {
    if (err.code === "ENOENT") {
      console.log(`File does not exist: ${filePath}`);
    } else {
      console.error(`Error deleting file: ${err}`);
    }
  }
}
