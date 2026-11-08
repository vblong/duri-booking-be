import { Op } from "sequelize";
import { diManagerV2 } from "../../../../main.js";
import { DiToken } from "../../../../modules/core/service-token.js";
import { Resource } from "../resource.model.js";
import { ServiceResource } from "./service-resource.model.js";
import { BookingServiceService } from "../../booking/booking-service/booking_service_service.js";

export class ServiceResourceService {
    async getRequiredResourcesByServiceId(
        serviceId: string,
    ): Promise<{ [key: number]: { resource: Resource; required: number } }> {
        try {
            const relationships = await ServiceResource.findAll({
                where: {
                    serviceId: serviceId,
                },
            });
            const resourceIds = relationships.map((e) => e.resourceId);
            const resources = await Resource.findAll({
                where: {
                    id: {
                        [Op.in]: resourceIds,
                    },
                },
                raw: true,
            });

            let results: { [key: number]: { resource: Resource; required: number } } =
                {};
            for (let res of resources) {
                const rela = relationships.find((e) => e.resourceId === res.id);
                if (rela)
                    results[res.id] = {
                        resource: res,
                        required: rela.quantity,
                    };
            }
            return results;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getRequiredResourceByServiceIds(serviceIds: string[]) {
        try {
            let results: { [key: number]: { resource: Resource; required: number } } =
                {};
            for (let id of serviceIds) {
                const localResult: {
                    [key: number]: { resource: Resource; required: number };
                } = await this.getRequiredResourcesByServiceId(id);
                for (let key of Object.keys(localResult)) {
                    let keyNum = Number.parseInt(key);
                    if (localResult[keyNum]) {
                        if (key in results === false) {
                            results[keyNum] = localResult[keyNum];
                        } else if (results[keyNum]) {
                            results[keyNum] = {
                                ...results[keyNum],
                                required: Math.max(
                                    results[keyNum].required,
                                    localResult[keyNum]?.required,
                                ),
                            };
                        }
                    }
                }
            }
            return results;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getUsedResourcesByBooking(bookingId: string) {
        try {
            const bookingServiceService: BookingServiceService = diManagerV2.get(
                DiToken.BOOKING_SERVICE_SERVICE,
            );
            const bookingServices = await bookingServiceService.getByBookingId(
                bookingId,
                false,
            );
            const results: { [key: number]: { resource: Resource; need: number } } =
                {};
            for (let bs of bookingServices) {
                const relas = await ServiceResource.findAll({
                    where: {
                        serviceId: bs.serviceId,
                    },
                    raw: true,
                });
                for (let sr of relas) {
                    const resource = await Resource.findByPk(sr.resourceId, {
                        raw: true,
                    });
                    if (!resource) continue;
                    if (sr.resourceId in results === false) {
                        results[sr.resourceId] = { resource, need: sr.quantity };
                    } else {
                        results[sr.resourceId] = {
                            resource: resource,
                            need: Math.max(results?.[sr.resourceId]?.need ?? 0, sr.quantity),
                        };
                    }
                }
            }
            return results;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
