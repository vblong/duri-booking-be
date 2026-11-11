// Runs the test suite once per timezone so host-timezone dependent code is caught
// (dev machines and production hosts differ). Usage: npm test [-- <TZ> ...]
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const DEFAULT_TIMEZONES = [
  "UTC",
  "Europe/Berlin",
  "America/New_York",
  "Asia/Tokyo",
  "Pacific/Auckland",
];

const timezones = process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_TIMEZONES;
const files = readdirSync("tests")
  .filter((f) => f.endsWith(".test.js"))
  .map((f) => `tests/${f}`);

const failed = [];
for (const tz of timezones) {
  console.log(`\n===== TZ=${tz} =====`);
  const result = spawnSync(process.execPath, ["--test", ...files], {
    stdio: "inherit",
    env: { ...process.env, TZ: tz },
  });
  if (result.status !== 0) failed.push(tz);
}

if (failed.length) {
  console.error(`\nFailed in timezones: ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`\nAll tests passed in: ${timezones.join(", ")}`);
