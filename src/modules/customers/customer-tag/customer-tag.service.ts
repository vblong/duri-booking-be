import { Op } from "sequelize";
import { diManagerV2 } from "../../../../main.js";
import { SERVICE_TOKEN } from "../../../../modules/core/service-token.js";
import { newError, ErrorEnum } from "../../errors/error.enum.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { EventTypes } from "../../events/event-types.js";
import { Customer } from "../customer/customer.model.js";
import {
    CustomerSystemTag,
    CustomerTag,
    CustomerTagType,
} from "./customer-tag.model.js";
import { CustomerProfile } from "../customer-profile/customer-profile.model.js";
import { CustomerTagMapService } from "./customer-tag-map.service.js";
import { Constants } from "../../../../consts.js";
import { Studio } from "../../studio/studio_model.js";

export class CustomerTagService {
    private readonly DEFAULT_SYSTEM_TAGS = Object.values(CustomerSystemTag);

    registerEventListeners() {
        const eventBusService: EventBusService = diManagerV2.get(
            SERVICE_TOKEN.EVENT_BUS,
        );

        eventBusService.on(EventTypes.Booking.Created, (data) =>
            this.updateCustomerSystemTags(data),
        );

        eventBusService.on(EventTypes.Store.Created, (data) =>
            this.createStoreSystemTag(data),
        );
    }

    async getMyStudios(actorId: string, studioId: string) {
        try {
            const tags = await CustomerTag.findAll({
                where: { storeId: studioId },
                raw: true,
            });
            return tags;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async createTag(studioId: string, name: string) {
        try {
            const tag = await CustomerTag.create({
                name,
                storeId: studioId,
                type: CustomerTagType.CUSTOM,
            });
            return tag;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async update(tagId: number, newName: string) {
        try {
            const tag = await CustomerTag.findByPk(tagId);
            if (!tag) throw newError(ErrorEnum.NotFound);
            if (tag.type === CustomerTagType.SYSTEM)
                throw newError(ErrorEnum.BadRequest);

            tag.name = newName;
            await tag.save();
            return tag;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async delete(tagId: number) {
        try {
            const tag = await CustomerTag.findByPk(tagId);
            if (!tag) throw newError(ErrorEnum.NotFound);
            if (tag.type === CustomerTagType.SYSTEM)
                throw newError(ErrorEnum.BadRequest);

            await tag.destroy();

            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    // Migration purpose only: browse through all studios and findout if they don't have any system tag then create it
    async createAllStudiosSystemTag() {
        try {
            const allStudios = await Studio.findAll({ raw: true });
            for (const s of allStudios) {
                await this.createStoreSystemTag({ id: s.id });
            }
            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async createStoreSystemTag(studioEvent: any) {
        try {
            const id = studioEvent.id;
            const studio = await Studio.findByPk(id);
            if (!studio) throw newError(ErrorEnum.NotFound);

            for (const tagName of this.DEFAULT_SYSTEM_TAGS) {
                const tag = await CustomerTag.findOne({
                    where: {
                        name: tagName,
                        type: CustomerTagType.SYSTEM,
                        storeId: id,
                    },
                });
                if (!tag) {
                    await CustomerTag.create({
                        name: tagName,
                        storeId: id,
                        type: CustomerTagType.SYSTEM,
                    });
                }
            }
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async updateCustomerSystemTags(bookingEvent: any) {
        try {
            const customerTagMapService: CustomerTagMapService = diManagerV2.get(
                SERVICE_TOKEN.CUSTOMER_TAG_MAP,
            );

            const storeId = bookingEvent?.studio?.id;
            let customers: any = await Customer.findAll({
                where: { storeId: storeId },
                raw: true,
            });
            const customerProfiles = await CustomerProfile.findAll({
                where: {
                    customerId: { [Op.in]: customers.map((e: any) => e.id) },
                },
                raw: true,
            });
            customers = customers.map((e: any) => ({
                ...e,
                profile: customerProfiles.find((cp) => cp.customerId === e.id),
            }));

            const sortByTotalSpent = customers.slice();
            sortByTotalSpent.sort((a: any, b: any) => {
                const aSpent = Number.parseInt(a?.profile?.totalSpent ?? "0");
                const bSpent = Number.parseInt(b?.profile?.totalSpent ?? "0");
                return aSpent > bSpent ? -1 : 1;
            });
            const totalCustomers = customers.length;
            const tenPercenth = totalCustomers * 0.1;
            const storeTags = await CustomerTag.findAll({
                where: {
                    storeId,
                },
                raw: true,
            });
            const vipTag = storeTags.find((t) => t.name === CustomerSystemTag.VIP);
            const loyalTag = storeTags.find(
                (t) => t.name === CustomerSystemTag.LOYAL,
            );
            const churnRiskTag: CustomerTag | undefined = storeTags.find(
                (t) => t.name === CustomerSystemTag.CHURN_RISK,
            );
            const newTag = storeTags.find((t) => t.name === CustomerSystemTag.NEW);
            if (!vipTag || !loyalTag || !churnRiskTag || !newTag) {
                // skip calculation this time and will
                await this.createStoreSystemTag({ id: storeId });
                return;
            }

            // TODO: lastVisit is studio wall-clock time stored as UTC but "now" is the real time, so the day thresholds below are off by the studio's UTC offset (see dayDiffFromNow in customer-profile.service.ts).
            const vipRequiredVisits = Constants.CUSTOMER.VIP_REQUIRED_VISITS;
            const churnRiskThreshold =
                Constants.CUSTOMER.CHURN_RISK_LAST_VISIT_LARGER_THAN;
            const loyalThreshold = Constants.CUSTOMER.LOYAL_LAST_VISIT_WITHIN_DAYS;
            const updateCustomerTags = async (c: any, idx: number) => {
                const totalVisits = Number.parseInt(c?.profile?.totalVisits ?? "0");
                // Update new tag
                if (totalVisits === 1) {
                    await customerTagMapService.addTag(c.id, newTag.id);
                } else {
                    await customerTagMapService.removeTag(c.id, newTag.id);
                }

                // Update VIP tags if possible (top 10% payer) and book at least 3 times
                if (
                    totalCustomers >= 10 &&
                    idx <= tenPercenth &&
                    totalVisits >= vipRequiredVisits
                ) {
                    await customerTagMapService.addTag(c.id, vipTag.id);
                } else {
                    await customerTagMapService.removeTag(c.id, vipTag.id);
                }

                // Update churn risk and loyal if possible
                if (c?.profile?.lastVisitAt) {
                    const lastVisit = new Date(c?.profile?.lastVisitAt);
                    const now = new Date();
                    const diff = Math.abs(now.getTime() - lastVisit.getTime());
                    const diffDays = Math.ceil(diff / (1000 * 3600 * 24));
                    if (diffDays >= churnRiskThreshold && lastVisit <= now) {
                        await customerTagMapService.addTag(c.id, churnRiskTag.id);
                    } else {
                        await customerTagMapService.removeTag(c.id, churnRiskTag.id);
                    }

                    if (totalVisits >= vipRequiredVisits && diffDays <= loyalThreshold) {
                        await customerTagMapService.addTag(c.id, loyalTag.id);
                    } else {
                        await customerTagMapService.removeTag(c.id, loyalTag.id);
                    }
                }
            };

            // A few customers at a time (the DB pool is small). Every customer is handled on
            // its own: one failure neither stops the others nor goes unnoticed. This used to
            // be forEach(async ...), which dropped the promises so any failure here ended
            // the whole process.
            const BATCH_SIZE = 5;
            for (let i = 0; i < sortByTotalSpent.length; i += BATCH_SIZE) {
                const batch = sortByTotalSpent.slice(i, i + BATCH_SIZE);
                const results = await Promise.allSettled(
                    batch.map((c: any, j: number) => updateCustomerTags(c, i + j)),
                );
                for (const result of results) {
                    if (result.status === "rejected")
                        console.error("Updating a customer's system tags failed", result.reason);
                }
            }

            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getTag(storeId: string, name: string, type: string) {
        try {
            const tag = await CustomerTag.findOne({
                where: {
                    storeId,
                    name,
                    type,
                },
                raw: true,
            });
            if (!tag) return null;
            return tag;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
