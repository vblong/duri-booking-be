import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import {
    NotificationChannel,
    NotificationEventType,
    NotificationPreferences,
} from "./notification-preferences.model.js";

export class NotificationPreferencesService {
    async getMy(userId: string) {
        try {
            const noti = await NotificationPreferences.findAll({
                where: {
                    userId,
                    studioId: null,
                },
                raw: true,
            });
            return noti;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getMyStudioNotis(actorId: string, studioId: string) {
        try {
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                studioId,
            );
            if (!canManage) throw new Error("Prohibited");

            const noti = await NotificationPreferences.findAll({
                where: { studioId },
            });

            return noti;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async toggleOwn(
        userId: string,
        event: NotificationEventType,
        channel: NotificationChannel,
        enabled: boolean,
    ) {
        try {
            let noti = await NotificationPreferences.findOne({
                where: {
                    userId,
                    studioId: null,
                    event,
                    channel,
                },
            });
            if (noti) {
                noti.enabled = enabled;
                await noti.save();
            } else {
                noti = await NotificationPreferences.create({
                    userId,
                    studioId: null,
                    channel,
                    event,
                    enabled,
                });
            }
            return noti;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async toggleStudio(
        actorId: string,
        userId: string,
        studioId: string,
        event: NotificationEventType,
        channel: NotificationChannel,
        enabled: boolean,
    ) {
        try {
            if (!studioId?.length) throw new Error("Cannot edit others property");
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                studioId,
            );
            if (!canManage) throw new Error("Prohibited");
            const employeeInStudio = await studioEmployeeService.isEmployeeInStudio(
                userId,
                studioId,
            );
            if (!employeeInStudio)
                throw new Error("Employee not belong to the studio");
            let noti = await NotificationPreferences.findOne({
                where: {
                    userId,
                    studioId,
                    event,
                    channel,
                },
            });
            if (noti) {
                noti.enabled = enabled;
                await noti.save();
            } else {
                noti = await NotificationPreferences.create({
                    userId,
                    studioId,
                    channel,
                    event,
                    enabled,
                });
            }
            return noti;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async isNotiEnabled(
        userId: string,
        studioId: string | null,
        event: NotificationEventType,
        channel: NotificationChannel,
    ) {
        try {
            // If noti is not yet existed => default to true
            const noti = await NotificationPreferences.findOne({
                where: {
                    userId,
                    studioId,
                    event,
                    channel,
                },
            });
            if (!noti) return true;

            return noti.enabled;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
