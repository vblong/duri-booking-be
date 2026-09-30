import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";

export function registerEventListeners() {
    // TODO Deprecated soon, use diManagerV2
    const storeService = diManager.get(DiToken.STUDIO);
    storeService.registerEventListeners();

    const mailSenderService = diManagerV2.get(SERVICE_TOKEN.MAIL_SENDER);
    mailSenderService.register();

    const customerProfileService = diManagerV2.get(
        SERVICE_TOKEN.CUSTOMER_PROFILE,
    );
    customerProfileService.registerEventListeners();

    const customerTagService = diManagerV2.get(SERVICE_TOKEN.CUSTOMER_TAG);
    customerTagService.registerEventListeners();

    const studioRoleService = diManagerV2.get(DiToken.STUDIO_ROLE);
    studioRoleService.registerEventListeners();
}
