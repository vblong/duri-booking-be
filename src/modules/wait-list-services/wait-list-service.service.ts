import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { ServiceExtraService } from "../service/service-extra/service_extra.service.js";
import { ServiceExtra } from "../service/service-extra/service_extra_model.js";
import { Service } from "../service/service/service_model.js";
import { ServiceService } from "../service/service/service_service.js";
import { WaitListService } from "./wait-list-service.model.js";

export class WaitListServiceService {
    // Called from other services/controller (not from endpoint)
    async create(
        waitListId: number,
        studioId: string,
        serviceIds: string[],
        serviceExtraIds: string[],
    ) {
        try {
            if (!serviceIds.length && !serviceExtraIds.length) return [];

            // Validate completed
            const waitListServices = await Promise.all(
                serviceIds.map((id) =>
                    WaitListService.create({
                        waitListId: waitListId,
                        serviceId: id,
                        studioId,
                    }),
                ),
            );
            const waitListServiceExtras = await Promise.all(
                serviceExtraIds.map((id) =>
                    WaitListService.create({
                        waitListId: waitListId,
                        serviceExtraId: id,
                        studioId,
                    }),
                ),
            );
            return { waitListServices, waitListServiceExtras };
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async remove(ids: number[]) {
        try {
            await Promise.all(
                ids.map((id) => WaitListService.destroy({ where: { id } })),
            );
            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getByWaitListId(waitListId: number) {
        try {
            const entries = await WaitListService.findAll({
                where: {
                    waitListId,
                },
                raw: true,
            });

            const serviceIds = entries
                .filter((e) => e.serviceId)
                .map((e) => e.serviceId);
            const serviceExtraIds = entries
                .filter((e) => e.serviceExtraId)
                .map((e) => e.serviceExtraId);

            const sService: ServiceService = diManagerV2.get(DiToken.SERVICE);
            const seService: ServiceExtraService = diManagerV2.get(
                DiToken.SERVICE_EXTRA,
            );

            let services: Service[] = await sService.getByIds(serviceIds);
            let serviceExtras: ServiceExtra[] =
                await seService.getByIds(serviceExtraIds);

            services = services.map((s: any) => ({
                ...s,
                serviceExtras: serviceExtras.filter((se: any) => se.serviceId === s.id),
            }));
            return { waitListId, services };
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
