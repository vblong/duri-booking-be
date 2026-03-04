import { Op } from "sequelize";
import { diManager } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { Resource } from "../resource/resource.model.js";
import { ServiceResource } from "./service-resource.model.js";

export class ServiceResourceService {
    async getMaximumConcurrentResourceByServiceId(serviceId: string): Promise<{ [key: number]: { resource: Resource, maxConcurrent: number } }> {
        try {
            const relationships = await ServiceResource.findAll({
                where: {
                    serviceId: serviceId
                }
            });
            const resourceIds = relationships.map(e => e.resourceId);
            const resources = await Resource.findAll({
                where: {
                    id: {
                        [Op.in]: resourceIds
                    }
                },
                raw: true
            });

            let results: { [key: number]: { resource: Resource, maxConcurrent: number } } = {}
            for (let res of resources) {
                const rela = relationships.find(e => e.resourceId === res.id);
                if (rela)
                    results[res.id] = {
                        resource: res,
                        maxConcurrent: rela.quantity
                    }
            }
            return results;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getMaximumConcurrentResourceByServiceIds(serviceIds: string[]) {
        try {
            let results: { [key: number]: { resource: Resource, maxConcurrent: number } } = {};
            for (let id of serviceIds) {
                const localResult: { [key: number]: { resource: Resource, maxConcurrent: number } } = await this.getMaximumConcurrentResourceByServiceId(id);
                for (let key of Object.keys(localResult)) {

                    let keyNum = Number.parseInt(key);
                    if (localResult[keyNum]) {
                        if (key in results === false) {
                            results[keyNum] = localResult[keyNum];
                        } else if (results[keyNum]) {
                            results[keyNum] = {
                                ...results[keyNum],
                                maxConcurrent: Math.min(results[keyNum].maxConcurrent, localResult[keyNum]?.maxConcurrent)
                            }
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
            const bookingServiceService = diManager.get(SERVICE_TOKEN.BOOKING_SERVICE_SERVICE);
            const bookingServices = await bookingServiceService.getByBookingId(bookingId);
            const results: { [key: number]: Resource } = {};
            for (let bs of bookingServices) {
                const relas = await ServiceResource.findAll({
                    where: {
                        serviceId: bs.serviceId
                    },
                    raw: true
                });
                for (let sr of relas) {
                    if (sr.resourceId in results === false) {
                        const resource = await Resource.findByPk(sr.resourceId, { raw: true });
                        if (resource)
                            results[sr.resourceId] = resource
                    }
                }
            }
            return results;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}