import multer from "multer";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { promises as fs } from "fs";
import heicConvert from "heic-convert";
import sharp from "sharp";
import { uploadsFolder } from "../environment.js";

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
  const fileTypes = /jpeg|jpg|png|gif|heic|heif/; // 👈 added heic/heif
  const extname = fileTypes.test(path.extname(file.originalname).toLowerCase());
  const mimeType = fileTypes.test(file.mimetype.toLowerCase());

  if (extname || mimeType) {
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
export async function normalizeImage(req, res, next) {
  console.log("normalizing file");
  if (!req.file) return next();

  const uploadDir = "./uploads";
  const inputPath = path.join(uploadDir, req.file.filename);
  let finalFilename = `${req.fileUuid}.jpg`;
  const outputPath = path.join(uploadDir, finalFilename);

  // 1. Handle HEIC separately
  if (req.file.originalname.toLowerCase().endsWith(".heic")) {
    const inputBuffer = await fs.readFile(inputPath);
    const outputBuffer = await heicConvert({
      buffer: inputBuffer,
      format: "JPEG",
      quality: 1,
    });

    await sharp(outputBuffer)
      .resize({
        width: 1024,
        height: 1024,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90 })
      .toFile(outputPath);

    await fs.unlink(inputPath);
  } else {
    // 2. All other formats (jpg, png, gif, etc.)
    const inputBuffer = await fs.readFile(inputPath);
    const tempOutputPath = `${inputPath}_temp`;
    await sharp(inputBuffer)
      .resize({
        width: 1024,
        height: 1024,
        format: "jpeg",
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90 })
      .toFile(tempOutputPath);
    await fs.unlink(inputPath);
    await fs.rename(tempOutputPath, outputPath);
  }

  // 3. Update req.file so routes always see .jpg
  req.file.filename = finalFilename;
  req.file.path = outputPath;
  req.file.mimetype = "image/jpeg";

  next();
}
