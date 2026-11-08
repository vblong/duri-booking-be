import cron from "node-cron";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { Constants } from "../../../consts.js";
import { TokenType } from "../user-token/user-token.model.js";
import { UserTokenService } from "../user-token/user-token.service.js";

export function deleteExpiredInvitationsCron() {
  cron.schedule(
    "0 1 * * *", // every day at 01:00
    async () => {
      console.log("Running delete expired invitations cron job...");

      try {
        console.time("expired-invitations-job");

        const userTokenService: UserTokenService = diManagerV2.get(
          DiToken.USER_TOKEN,
        );
        const deleted = await userTokenService.deleteTokensExpiredBefore(
          TokenType.STUDIO_MEMBER_INVITATION,
          Constants.EXPIRED_INVITATION_RETENTION_DAYS,
        );
        console.log(`Deleted ${deleted} expired invitation(s)`);
        console.timeEnd("expired-invitations-job");
      } catch (err) {
        console.error("Cron: Delete expired invitations failed:", err);
      }
    },
    {
      timezone: "Europe/Berlin",
    },
  );
}
