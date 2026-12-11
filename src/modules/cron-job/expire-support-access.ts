import cron from "node-cron";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { SupportAccessService } from "../support-access/support-access.service.js";

export function expireSupportAccessCron() {
  cron.schedule(
    "*/15 * * * *", // every 15 minutes
    async () => {
      console.log("Running expire support access cron job...");

      try {
        console.time("expire-support-access-job");

        const supportAccessService: SupportAccessService = diManagerV2.get(
          DiToken.SUPPORT_ACCESS,
        );
        const removed = await supportAccessService.expireDueAccesses();

        console.log(`Removed ${removed} expired support access(es)`);
        console.timeEnd("expire-support-access-job");
      } catch (err) {
        console.error("Cron: Expire support access failed:", err);
      }
    },
    {
      timezone: "Europe/Berlin",
    },
  );
}
