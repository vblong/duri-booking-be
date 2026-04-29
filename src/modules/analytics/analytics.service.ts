import { col, fn, literal, Op } from "sequelize";
import {
    Booking,
    BookingService,
    BookingType,
    Service,
} from "../../../db/model_registry.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { diManager } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";

export class AnalyticsService {
    async statsOverview(studioId: string, from: Date, to: Date) {
        try {
            const defaultBookingType = await (BookingType as any).findOne({
                where: {
                    studioId,
                    default: true,
                },
                raw: true,
            });
            if (!defaultBookingType) throw newError(ErrorEnum.NotFound);
            from.setHours(0, 0, 0, 0);
            to.setHours(23, 59, 59, 0);
            const where = {
                createdAt: {
                    [Op.between]: [from, to],
                },
                status: "open",
                bookingTypeId: defaultBookingType.id,
            };

            const kpiQuery = (Booking as any).findAll({
                where,
                attributes: [
                    [fn("SUM", col("bookingTotalPrice")), "totalRevenue"],
                    [fn("COUNT", col("id")), "bookingCount"],
                ],
                raw: true,
            });

            const uniqueCustomersQuery = (Booking as any).count({
                where: {
                    ...where,
                    customerId: {
                        [Op.ne]: null,
                    },
                },
                distinct: true,
                col: "customerId",
            });

            const revenueSeriesQuery = (Booking as any).findAll({
                where,
                attributes: [
                    [fn("DATE", col("createdAt")), "date"],
                    [
                        fn(
                            "SUM",
                            literal(
                                `CASE WHEN status = 'open' THEN bookingTotalPrice ELSE 0 END`,
                            ),
                        ),
                        "revenue",
                    ],
                    [fn("COUNT", col("id")), "count"],
                ],
                group: [fn("DATE", col("createdAt"))],
                order: [[fn("DATE", col("createdAt")), "ASC"]],
                raw: true,
            });

            // top service
            const topServiceQuery = (BookingService as any).findAll({
                include: [
                    {
                        model: Booking,
                        where,
                        attributes: [],
                    },
                    {
                        model: Service,
                        attributes: ["id", "name"],
                    },
                ],
                attributes: ["serviceId", [fn("COUNT", col("serviceId")), "count"]],
                group: ["serviceId", "Service.id"],
                order: [[literal("count"), "DESC"]],
                limit: 1,
                raw: true,
            });

            const topEmployeeQuery = await (Booking as any).findAll({
                where,
                attributes: [
                    "employeeId",
                    [fn("SUM", col("bookingTotalPrice")), "revenue"],
                ],
                group: ["employeeId"],
                order: [[literal("revenue"), "DESC"]],
                limit: 1,
                raw: true,
            });

            const [kpi, revenueSeries, topEmployee, topService, uniqueCustomers] =
                await Promise.all([
                    kpiQuery,
                    revenueSeriesQuery,
                    topEmployeeQuery,
                    topServiceQuery,
                    uniqueCustomersQuery,
                ]);

            const revenuePerEmployee = await this.getRevenueOfEmployees(
                studioId,
                defaultBookingType.id,
                from,
                to,
            );

            return {
                kpis: kpi[0],
                revenueSeries,
                revenuePerEmployee,
                topEmployee: topEmployee[0] || null,
                topService: topService[0] || null,
                uniqueCustomers,
            };
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getRevenueOfEmployees(
        studioId: string,
        defaultBookingTypeId: string,
        from: Date,
        to: Date,
    ) {
        try {
            const studioEmployeeService = diManager.get(DiToken.STUDIO_EMPLOYEE);
            const employees = await studioEmployeeService.getByStudioId(studioId);

            const revenues = await Promise.all(
                employees.map((e: any) =>
                    this.revenuePerEmployee(defaultBookingTypeId, e.id, from, to),
                ),
            );
            return revenues;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async revenuePerEmployee(
        defaultBookingTypeId: string,
        employeeId: string,
        from: Date,
        to: Date,
    ) {
        try {
            const result = await (Booking as any).findAll({
                where: {
                    employeeId,
                    createdAt: {
                        [Op.between]: [new Date(from), new Date(to)],
                    },
                    status: "open",
                    bookingTypeId: defaultBookingTypeId,
                },
                attributes: [
                    [fn("DATE", col("createdAt")), "date"],

                    // revenue (only completed bookings)
                    [fn("SUM", col("bookingTotalPrice")), "revenue"],

                    // booking count
                    [
                        fn("SUM", literal(`CASE WHEN status = 'open' THEN 1 ELSE 0 END`)),
                        "count",
                    ],
                ],
                group: [fn("DATE", col("createdAt"))],
                order: [[fn("DATE", col("createdAt")), "ASC"]],
                raw: true,
            });
            return { employeeId, series: result };
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
