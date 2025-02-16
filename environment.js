const path = require("path");
const prodMode = () => {
  return process.argv?.[2] === "production";
};
const uploadsFolder = path.join(__dirname, ".");

module.exports = { prodMode, uploadsFolder };
