import cron from "node-cron";
import { CustomerProfileService } from "../customers/customer-profile/customer-profile.service.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { deleteOldWaitListEntriesCron } from "./delete-old-waitlist.js";
import { deleteExpiredInvitationsCron } from "./delete-expired-invitations.js";
import { expireSupportAccessCron } from "./expire-support-access.js";

export function initCrons() {
    refreshProfilesCron();
    deleteOldWaitListEntriesCron();
    deleteExpiredInvitationsCron();
    expireSupportAccessCron();
}

let isRunning = false;

function refreshProfilesCron() {
    cron.schedule(
        "0 0 * * *", // every midnight
        // "*/5 * * * * *", // every 5 secs
        async () => {
            if (isRunning) return;

            isRunning = true;

            console.log("Running daily refresh profile cron job at midnight...");

            try {
                console.time("job");
                const customerProfileService: CustomerProfileService = diManagerV2.get(
                    DiToken.CUSTOMER_PROFILE,
                );
                await customerProfileService.resyncProfiles();
                console.timeEnd("job");
                isRunning = false;
            } catch (err) {
                console.error("Cron: Refresh prfofiles failed:", err);
                isRunning = false;
            } finally {
                isRunning = false;
            }
        },
        {
            timezone: "Europe/Berlin",
        },
    );
}
