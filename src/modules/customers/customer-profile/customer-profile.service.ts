import { col, fn, Op, where } from "sequelize";
import { diManager, diManagerV2 } from "../../../../main.js";
import { SERVICE_TOKEN } from "../../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { Customer } from "../customer/customer.model.js";
import { CustomerProfile } from "./customer-profile.model.js";
import {
    Booking,
    BookingService,
    Service,
} from "../../../../db/model_registry.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { EventTypes } from "../../events/event-types.js";
import { convertTZ } from "../../../../helper/date_helper.js";
import { CustomerTagMap } from "../customer-tag/customer-tag-map.model.js";

export class CustomerProfileService {
    registerEventListeners() {
        const eventBusService: EventBusService = diManagerV2.get(
            SERVICE_TOKEN.EVENT_BUS,
        );
        eventBusService.on(EventTypes.Booking.Created, (data) => {
            const id = data.generatedBookingId || data.id;
            if (id) this.updateProfileWithBooking(id);
        });

        eventBusService.on(EventTypes.Booking.Cancelled, (data) => {
            const id = data.generatedBookingId || data.id;
            if (id) this.updateProfileCancelCount(id, data);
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
            const bookingService = diManager.get(SERVICE_TOKEN.BOOKING);
            const booking = await bookingService.getById(bookingId);
            if (!booking) throw newError(ErrorEnum.NotFound);

            if (!booking.customerId)
                throw new Error("Can't find customer from booking");
            const profile = await CustomerProfile.findOne({
                where: { customerId: booking.customerId },
            });

            if (!profile) throw newError(ErrorEnum.NotFound);
            // Calculate employee id
            const favEmployeeId = await (Booking as any)?.findAll({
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
            if (favEmployeeId.length)
                profile.favEmployeeId = favEmployeeId[0]?.employeeId;

            // Calculate favorite serviceId
            const allBookings = await (Booking as any).findAll({
                where: {
                    customerId: booking.customerId,
                },
                limit: 100,
                raw: true,
            });

            // serviceId in booking-service table can be an entry in table service or serviceExtra
            let allServices = await (BookingService as any).findAll({
                where: {
                    bookingId: { [Op.in]: allBookings.map((b: any) => b.id) },
                },
                raw: true,
            });

            const allServiceIds = allServices.map((s: any) => s.serviceId);
            const realServices = await (Service as any).findAll({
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
                const currentServiceCounts = serviceCounts[s.serviceid] ?? 1;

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

    async updateProfileCancelCount(bookingId: string, bookingEventObj: any) {
        try {
            const bookingService = diManager.get(SERVICE_TOKEN.BOOKING);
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
                    phone: { [Op.like]: `%${searchTerm}%` },
                    email: { [Op.like]: `%${searchTerm}%` },
                },
            };

            let ids: number[] = [];
            if (tagIds.length) {
                const customerFiltersOnTag = (
                    await CustomerTagMap.findAll({
                        where: { tagId: { [Op.in]: tagIds } },
                        raw: true,
                    })
                ).map((t) => t.customerId);
                ids = [...customerFiltersOnTag, ...ids];
            }

            if (favEmployeeIds.length) {
                const customerFiltersOnFavEmployee = (
                    await CustomerProfile.findAll({
                        where: {
                            favEmployeeId: { [Op.in]: favEmployeeIds },
                        },
                        raw: true,
                    })
                ).map((cp) => cp.customerId);
                ids = [...customerFiltersOnFavEmployee, ...ids];
            }
            if (tagIds.length || favEmployeeIds.length)
                query = { ...query, id: { [Op.in]: ids } };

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
}
