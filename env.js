import dotenv from "dotenv";
dotenv.config({
  path: "./.env",
  override: true,
});

// Booking times are stored as wall-clock values and parsed with Date; pinning the
// process to UTC keeps dev, prod and CI identical regardless of the host timezone.
process.env.TZ = "UTC";
