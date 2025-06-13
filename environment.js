import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const prodMode = () => {
  return process.argv?.[2] === "production";
};
export const uploadsFolder = path.join(__dirname, ".");
