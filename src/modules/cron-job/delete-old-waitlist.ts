import cron from "node-cron";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { WaitListService } from "../wait-list/wait-list.service.js";

export function deleteOldWaitListEntriesCron() {
    cron.schedule(
        "0 0 * * 0", // every sunday midnight
        async () => {
            console.log(
                "Running delete wait list entries cron job on sunday midnight...",
            );

            try {
                console.time("waitlist-job");

                const waitListService: WaitListService = diManagerV2.get(
                    DiToken.WaitList,
                );
                await waitListService.deleteOldEntriesV2();
                console.timeEnd("waitlist-job");
            } catch (err) {
                console.error("Cron: Delete old wait list entries failed:", err);
            }
        },
        {
            timezone: "Europe/Berlin",
        },
    );
}
