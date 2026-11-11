import { Temporal } from "@js-temporal/polyfill";
import { col, fn, Op } from "sequelize";
import { Constants } from "../../../../consts.js";
import { sequelize } from "../../../../db/sequelize.js";
import { convertTZ } from "../../../../helper/date_helper.js";
import { normalizePhone } from "../../../../helper/phone_helper.js";
import {
    dbValueToLocal,
    nowInTimezone,
} from "../../../../helper/studio_time.js";
import { diManager, diManagerV2 } from "../../../../main.js";
import {
    DiToken,
    SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { EventTypes } from "../../events/event-types.js";
import { Service } from "../../service/service/service_model.js";
import { CustomerTagMap } from "../customer-tag/customer-tag-map.model.js";
import {
    CustomerSystemTag,
    CustomerTag,
} from "../customer-tag/customer-tag.model.js";
import { Customer } from "../customer/customer.model.js";
import { CustomerProfile } from "./customer-profile.model.js";
import { BookingService } from "../../booking/booking-service/booking_service_model.js";
import { Booking } from "../../booking/booking_model.js";
import { BookingManagementService } from "../../booking/booking_service.js";

export class CustomerProfileService {
    registerEventListeners() {
        const eventBusService: EventBusService = diManagerV2.get(
            SERVICE_TOKEN.EVENT_BUS,
        );
        eventBusService.on(EventTypes.Booking.Created, (data) => {
            const id = data.generatedBookingId || data.id;
            if (id) return this.updateProfileWithBooking(id);
        });

        eventBusService.on(EventTypes.Booking.Cancelled, (data) => {
            const id = data.generatedBookingId || data.id;
            if (id) return this.updateProfileCancelCountV2(id, data);
        });
    }

    async createFromNewCustomer(customer: Customer) {
        try {
            if (!customer) return;

            let cp = await CustomerProfile.findOne({
                where: { customerId: customer.id },
            });
            if (cp) return cp;

            cp = await CustomerProfile.create({
                customerId: customer.id,
            });

            return cp;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async addBookingToProfile(
        customerId: number,
        totalPrice: number,
        bookingTime: Date,
    ) {
        try {
            const cp = await CustomerProfile.findOne({ where: { customerId } });
            if (!cp) throw new Error("Customer profile not found");

            const newTotalSpent = cp.totalSpent + totalPrice;
            const newTotalVisits = cp.totalVisits + 1;
            const newAvgSpent = (cp.totalSpent + totalPrice) / (cp.totalVisits + 1);
            const newLastVisit = bookingTime;
            cp.totalSpent = newTotalSpent;
            cp.totalVisits = newTotalVisits;
            cp.avgSpent = newAvgSpent;
            cp.lastVisitAt = newLastVisit;
            await cp.save();
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async updateProfileWithBooking(bookingId: string) {
        try {
            const bookingService: BookingManagementService = diManagerV2.get(DiToken.BOOKING);
            const booking = await bookingService.getById(bookingId);
            if (!booking) throw newError(ErrorEnum.NotFound);

            if (!booking.customerId)
                throw new Error("Can't find customer from booking");
            const profile = await CustomerProfile.findOne({
                where: { customerId: booking.customerId },
            });

            if (!profile) throw newError(ErrorEnum.NotFound);
            // Calculate employee id
            const favEmployeeId = await Booking.findAll({
                where: {
                    customerId: booking.customerId,
                    dynamicEmployee: false,
                },
                attributes: [
                    "employeeId",
                    [fn("COUNT", col("employeeId")), "booking_count"],
                ],
                group: ["employeeId"],
                order: [[fn("COUNT", col("employeeId")), "DESC"]],
                limit: 1,
                raw: true,
            });
            if (favEmployeeId?.[0]?.employeeId)
                profile.favEmployeeId = favEmployeeId[0]?.employeeId;

            // Calculate favorite serviceId
            const allBookings = await Booking.findAll({
                where: {
                    customerId: booking.customerId,
                },
                limit: 100,
                raw: true,
            });

            // serviceId in booking-service table can be an entry in table service or serviceExtra
            let allServices = await BookingService.findAll({
                where: {
                    bookingId: { [Op.in]: allBookings.map((b: any) => b.id) },
                },
                raw: true,
            });

            const allServiceIds = allServices.map((s: any) => s.serviceId);
            const realServices = await Service.findAll({
                where: {
                    id: { [Op.in]: allServiceIds },
                },
                attributes: ["id"],
                raw: true,
            });
            const realServiceIds = new Set(realServices.map((s: any) => s.id));
            allServices = allServices.filter((s: any) =>
                realServiceIds.has(s.serviceId),
            );

            // keep only entries that are in table service
            let favServiceId = "";
            let maxBookedServiceId = 0;
            const serviceCounts: { [key: string]: number } = {};
            for (const s of allServices) {
                serviceCounts[s.serviceId] = (serviceCounts[s.serviceId] ?? 0) + 1;
                const currentServiceCounts = serviceCounts[s.serviceId] ?? 1;

                if (currentServiceCounts >= maxBookedServiceId) {
                    maxBookedServiceId = serviceCounts[s.serviceId] ?? 0;
                    favServiceId = s.serviceId;
                }
            }

            if (favServiceId.length) profile.favServiceId = favServiceId;
            const newTotalVisits = allBookings.filter(
                (b: any) => b.bookingTotalPrice > 0,
            ).length;
            const newTotalSpent = allBookings.reduce(
                (a: number, c: any) => a + c.bookingTotalPrice,
                0,
            );
            const newAvgSpent = newTotalSpent / newTotalVisits;

            // Calculate primitive values
            profile.totalSpent = newTotalSpent;
            profile.avgSpent = newAvgSpent;
            profile.totalVisits = newTotalVisits;
            profile.lastVisitAt = new Date(booking.bookingTime);

            await profile.save();
            return profile;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    /** @deprecated Use updateProfileCancelCountV2. Compares a host-local Date with the stored wall-clock time, and zeroes the customer's totals (Math.min where Math.max was meant); to be removed. */
    async updateProfileCancelCount(bookingId: string, bookingEventObj: any) {
        try {
            const bookingService: BookingManagementService = diManagerV2.get(DiToken.BOOKING);
            const booking = await bookingService.getById(bookingId);
            if (!booking) throw newError(ErrorEnum.NotFound);

            if (!booking.customerId)
                throw new Error("Can't find customer from booking");
            const profile = await CustomerProfile.findOne({
                where: { customerId: booking.customerId },
            });

            if (!profile) throw newError(ErrorEnum.NotFound);

            profile.cancelCount = profile.cancelCount + 1;

            let tz = "Europe/Berlin";
            if (bookingEventObj?.studio?.timezone?.length)
                tz = bookingEventObj.studio.timezone;
            const now = new Date();
            const nowStudioTimezone = convertTZ(now, tz);

            // Only update primitive if cancellation < the booking's time
            if (nowStudioTimezone < new Date(booking.bookingTime)) {
                const newTotalSpent = profile.totalSpent - booking.bookingTotalPrice;
                const newTotalVisits = profile.totalVisits - 1;
                const newAvgSpent = newTotalSpent / newTotalVisits;
                profile.totalSpent = Math.min(newTotalSpent, 0);
                profile.totalVisits = Math.min(newTotalVisits, 0);
                profile.avgSpent = Math.min(newAvgSpent, 0);
            }

            await profile.save();

            return profile;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    /**
     * Replacement for updateProfileCancelCount. Differences:
     * - "is the booking still upcoming" compares the studio's wall-clock time with the
     *   stored wall-clock time; no host timezone is involved
     * - cancelling an upcoming booking takes its amount and one visit off the totals but
     *   never below 0. The old code used Math.min(x, 0) where it meant "not below 0", so
     *   every such cancellation set the customer's total spent, visits and average to 0
     *   (or negative), and the average divided by zero when no visit was left.
     */
    async updateProfileCancelCountV2(bookingId: string, bookingEventObj: any) {
        try {
            const bookingService: BookingManagementService = diManagerV2.get(DiToken.BOOKING);
            const booking = await bookingService.getById(bookingId);
            if (!booking) throw newError(ErrorEnum.NotFound);

            if (!booking.customerId)
                throw new Error("Can't find customer from booking");
            const profile = await CustomerProfile.findOne({
                where: { customerId: booking.customerId },
            });
            if (!profile) throw newError(ErrorEnum.NotFound);

            profile.cancelCount = profile.cancelCount + 1;

            const timezone = bookingEventObj?.studio?.timezone?.length
                ? bookingEventObj.studio.timezone
                : "Europe/Berlin";
            const stillUpcoming =
                Temporal.PlainDateTime.compare(
                    nowInTimezone(timezone),
                    dbValueToLocal(new Date(booking.bookingTime)),
                ) < 0;
            if (stillUpcoming) {
                const spent = Math.max(
                    Number(profile.totalSpent) - Number(booking.bookingTotalPrice),
                    0,
                );
                const visits = Math.max(Number(profile.totalVisits) - 1, 0);
                profile.totalSpent = spent;
                profile.totalVisits = visits;
                profile.avgSpent = visits > 0 ? spent / visits : 0;
            }

            await profile.save();
            return profile;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getByBookingIds(bookingIds: string[]) {
        try {
            const bookings = await (Booking as any).findAll({
                where: {
                    id: {
                        [Op.in]: bookingIds,
                    },
                    customerId: { [Op.ne]: null },
                },
                raw: true,
            });
            const customerIds = bookings
                .filter((b: any) => b.customerId)
                .map((b: any) => b.customerId);
            let customers: Partial<Customer>[] = [];
            let rows = await Customer.findAll({
                where: { id: { [Op.in]: customerIds } },
                raw: true,
            });
            const customerProfiles = await CustomerProfile.findAll({
                where: {
                    customerId: {
                        [Op.in]: customerIds,
                    },
                },
                raw: true,
            });
            const allCustomerTags = await CustomerTagMap.findAll({
                where: {
                    customerId: {
                        [Op.in]: customerIds,
                    },
                },
                raw: true,
            });
            customers = rows.map((c) => ({
                ...c,
                profile: customerProfiles.find((cp) => cp?.customerId === c.id),
                tags: allCustomerTags.filter((ct) => ct.customerId === c.id),
            }));

            return customers;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getByStudioId(
        studioId: string,
        paginable: {
            pageSize: number;
            pageIndex: number;
            searchTerm: string;
            sortOrder: "asc" | "desc";
            sortKey: string;
        },
        filters: { tagIds: string[]; favEmployeeIds: string[] },
    ) {
        const { pageSize, pageIndex, searchTerm, sortOrder, sortKey } = paginable;
        const { tagIds, favEmployeeIds } = filters;
        try {
            let query: any = {
                storeId: studioId,
                [Op.or]: {
                    name: { [Op.like]: `%${searchTerm}%` },
                    phone: { [Op.like]: `%${normalizePhone(searchTerm) ?? searchTerm}%` },
                    email: { [Op.like]: `%${searchTerm}%` },
                },
            };

            let customerTagIds: number[] = [];
            if (tagIds.length) {
                const customerFiltersOnTag = (
                    await CustomerTagMap.findAll({
                        where: { tagId: { [Op.in]: tagIds } },
                        raw: true,
                    })
                ).map((t) => t.customerId);
                customerTagIds = [...customerFiltersOnTag];
            }

            let customerFavEmployeeIds: number[] = [];
            if (favEmployeeIds.length) {
                const customerFiltersOnFavEmployee = (
                    await CustomerProfile.findAll({
                        where: {
                            favEmployeeId: { [Op.in]: favEmployeeIds },
                        },
                        raw: true,
                    })
                ).map((cp) => cp.customerId);
                customerFavEmployeeIds = [...customerFiltersOnFavEmployee];
            }
            if (favEmployeeIds.length)
                customerTagIds = customerTagIds.filter((x) =>
                    customerFavEmployeeIds.includes(x),
                );
            if (tagIds.length || favEmployeeIds.length)
                query = { ...query, id: { [Op.in]: customerTagIds } };

            let { count, rows } = await Customer.findAndCountAll({
                where: query,
                limit: pageSize,
                offset: (pageIndex - 1) * pageSize,
                order: [[sortKey, sortOrder]],
                raw: true,
            });
            let customers: Partial<Customer>[] = rows;
            const customerIds = customers
                .map((c) => c.id)
                .filter((id) => id !== undefined);
            const customerProfiles = await Promise.all(
                customers.map((c) =>
                    CustomerProfile.findOne({ where: { customerId: c.id }, raw: true }),
                ),
            );

            const allCustomerTags = await CustomerTagMap.findAll({
                where: {
                    customerId: {
                        [Op.in]: customerIds,
                    },
                },
                raw: true,
            });

            customers = customers.map((c) => ({
                ...c,
                profile: customerProfiles.find((cp) => cp?.customerId === c.id),
                tags: allCustomerTags.filter((ct) => ct.customerId === c.id),
            }));

            const totalItems = count;
            const totalPages = Math.ceil(totalItems / pageSize);

            return {
                data: customers,
                meta: {
                    totalItems,
                    totalPages,
                    pageIndex,
                    pageSize,
                },
            };
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async tryUpdateName(customerId: number, newName: string) {
        try {
            if (!customerId || !newName?.length) return;
            const cus = await Customer.findByPk(customerId);
            if (!cus) return;
            if (cus.nameVerified) return;

            const scoreName = (name: string) => {
                if (!name) return 0;
                let score = 0;
                score += name.length;
                if (name.includes(" ")) score += 10;
                score += name.split(" ").length * 5;
                return score;
            };

            if (scoreName(newName) > scoreName(cus.name)) {
                cus.name = newName;
                await cus.save();
            }

            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    // TODO(data loss): customers without a profile row are DELETED here (toBeDeleted), and bookings keep customerId NULL. Also almost every call below (resyncProfile, save, destroy, add/removeTag) is not awaited, so failures only show up as "Unhandled promise rejection" log lines. Decide whether a missing profile should be created instead, and await the work.
    async resyncProfiles() {
        try {
            const BATCH_SIZE = 100;
            let offset = 0;

            const vipCustomers = await this.getVipCustomers();

            while (true) {
                const customers = await Customer.findAll({
                    attributes: ["id", "storeId"],
                    limit: BATCH_SIZE,
                    offset,
                });

                if (customers.length === 0) break;

                const toBeDeleted: Customer[] = [];
                for (const c of customers) {
                    const profile = await CustomerProfile.findByPk(c.id);
                    if (!profile) {
                        toBeDeleted.push(c);
                        continue;
                    }

                    this.resyncProfile(c, profile, vipCustomers);
                }

                for (const c of toBeDeleted) {
                    c.destroy();
                }

                offset += BATCH_SIZE;
            }

            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    // TODO: compares the real current time with lastVisitAt, which is the studio's wall-clock time stored as UTC; the error is the studio's UTC offset (hours), so a loyal/churn threshold can flip up to a day early or late. Use studioDateDaysAgo / a studio-aware "now" from studio_time.js (also in customer-tag.service.ts updateCustomerSystemTags).
    dayDiffFromNow(date: Date) {
        const now = new Date();
        const diff = Math.abs(now.getTime() - date.getTime());
        const diffDays = Math.ceil(diff / (1000 * 3600 * 24));
        return diffDays;
    }

    async updateNewTag(customer: Customer, profile: CustomerProfile, stats: any) {
        try {
            const newTag = await CustomerTag.findOne({
                where: {
                    name: CustomerSystemTag.NEW,
                    storeId: customer.storeId,
                },
                raw: true,
            });
            if (!newTag) return;
            const customerTagMapService = diManagerV2.get(DiToken.CUSTOMER_TAG_MAP);
            const isNew = Number.parseInt(`${stats?.totalVisits}`) === 1;
            if (isNew) {
                customerTagMapService.addTag(profile.customerId, newTag.id);
            } else {
                customerTagMapService.removeTag(profile.customerId, newTag.id);
            }
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async updateVIPTag(
        customer: Customer,
        profile: CustomerProfile,
        stats: any,
        vipCustomers: number[],
    ) {
        try {
            const vipTag = await CustomerTag.findOne({
                where: {
                    name: CustomerSystemTag.VIP,
                    storeId: customer.storeId,
                },
                raw: true,
            });
            if (!vipTag) return;
            const customerTagMapService = diManagerV2.get(DiToken.CUSTOMER_TAG_MAP);
            const isVip =
                vipCustomers.includes(customer.id) &&
                Number.parseInt(`${stats?.totalVisits}`) >=
                Constants.CUSTOMER.VIP_REQUIRED_VISITS;
            if (isVip) {
                customerTagMapService.addTag(profile.customerId, vipTag.id);
            } else {
                customerTagMapService.removeTag(profile.customerId, vipTag.id);
            }
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }
    async updateLoyalTag(
        customer: Customer,
        profile: CustomerProfile,
        stats: any,
    ) {
        try {
            const loyalTag = await CustomerTag.findOne({
                where: {
                    name: CustomerSystemTag.LOYAL,
                    storeId: customer.storeId,
                },
                raw: true,
            });
            if (!loyalTag) return;
            const customerTagMapService = diManagerV2.get(DiToken.CUSTOMER_TAG_MAP);
            const isLoyal =
                Number.parseInt(`${stats?.totalVisits}`) >= 3 &&
                this.dayDiffFromNow(new Date(stats.lastVisitAt)) <=
                Constants.CUSTOMER.LOYAL_LAST_VISIT_WITHIN_DAYS;
            if (isLoyal) {
                customerTagMapService.addTag(profile.customerId, loyalTag.id);
            } else {
                customerTagMapService.removeTag(profile.customerId, loyalTag.id);
            }
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }
    async updateChurnRiskTag(
        customer: Customer,
        profile: CustomerProfile,
        stats: any,
    ) {
        try {
            const churnRiskTag = await CustomerTag.findOne({
                where: {
                    name: CustomerSystemTag.CHURN_RISK,
                    storeId: customer.storeId,
                },
                raw: true,
            });
            if (!churnRiskTag || !stats.lastVisitAt) return;
            const customerTagMapService = diManagerV2.get(DiToken.CUSTOMER_TAG_MAP);
            const isChurnRisk =
                this.dayDiffFromNow(new Date(stats.lastVisitAt)) >=
                Constants.CUSTOMER.CHURN_RISK_LAST_VISIT_LARGER_THAN;
            if (isChurnRisk) {
                customerTagMapService.addTag(profile.customerId, churnRiskTag.id);
            } else {
                customerTagMapService.removeTag(profile.customerId, churnRiskTag.id);
            }
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async resyncProfile(
        customer: Customer,
        profile: CustomerProfile,
        vipCustomers: number[],
    ) {
        try {
            const stats = await this.getCustomerStats(profile.customerId);
            console.log(stats);
            console.log(vipCustomers);
            // Save to db
            profile.totalVisits = stats.stotalVisits;
            profile.totalSpent = stats.totalSpent;
            profile.avgSpent = stats.savgSpent;
            profile.lastVisitAt = stats.lastVisitAt;
            profile.favEmployeeId = stats.favoriteEmployeeId;
            profile.favServiceId = stats.favoriteServiceId;
            profile.save();

            this.updateNewTag(customer, profile, stats);
            this.updateVIPTag(customer, profile, stats, vipCustomers);
            this.updateLoyalTag(customer, profile, stats);
            this.updateChurnRiskTag(customer, profile, stats);
            return profile;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getCustomerStats(customerId: number) {
        try {
            const [stats] = await sequelize.query(
                `
                    SELECT
                    COUNT(*) AS totalVisits,
                    COALESCE(SUM(b.bookingTotalPrice), 0) AS totalSpent,
                    COALESCE(AVG(b.bookingTotalPrice), 0) AS avgSpent,
                    MAX(b.bookingTime) AS lastVisitAt
                    FROM booking b
                    WHERE 
                    b.customerId = :customerId
                    AND b.status = 'open'
                    AND b.bookingTime < NOW()
                `,
                {
                    replacements: { customerId },
                    type: sequelize.QueryTypes.SELECT,
                },
            );

            const [favEmployee] = await sequelize.query(
                `
                    SELECT b.employeeId
                    FROM booking b
                    WHERE 
                    b.customerId = :customerId
                    AND b.status = 'open'
                    AND b.bookingTime < NOW()
                    AND b.dynamic_employee = false
                    AND b.employeeId IS NOT NULL
                    GROUP BY b.employeeId
                    ORDER BY COUNT(*) DESC
                    LIMIT 1
                `,
                {
                    replacements: { customerId },
                    type: sequelize.QueryTypes.SELECT,
                },
            );

            const [favService] = await sequelize.query(
                `
                    SELECT  bs.serviceId,
                    COUNT(*) as count
                    FROM booking b
                    JOIN booking_service bs ON bs.bookingId = b.id
                    JOIN service s ON s.id = bs.serviceId
                    WHERE 
                    b.customerId = :customerId
                    AND b.status = 'open'
                    AND b.bookingTime < NOW()
                    GROUP BY bs.serviceId
                    ORDER BY count DESC
                    LIMIT 1;
                `,
                {
                    replacements: { customerId },
                    type: sequelize.QueryTypes.SELECT,
                },
            );

            return {
                ...stats,
                favoriteEmployeeId: favEmployee?.employeeId || null,
                favoriteServiceId: favService?.serviceId || null,
            };
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getVipCustomers() {
        try {
            let vipCustomers = await sequelize.query(
                `
                WITH customer_stats AS (
                    SELECT 
                    b.customerId,
                    SUM(b.bookingTotalPrice) AS totalSpent
                    FROM booking b
                    WHERE 
                    b.status = 'open'
                    AND b.bookingTime < NOW()
                    GROUP BY b.customerId
                ),
                ranked AS (
                    SELECT 
                    customerId,
                    totalSpent,
                    NTILE(10) OVER (ORDER BY totalSpent DESC) AS percentile
                    FROM customer_stats
                )
                SELECT customerId
                FROM ranked
                WHERE percentile = 1
                `,
                {
                    type: sequelize.QueryTypes.SELECT,
                },
            );
            vipCustomers = vipCustomers
                .filter((c: any) => c.customerId)
                .map((c: any) => c.customerId);

            return vipCustomers;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
