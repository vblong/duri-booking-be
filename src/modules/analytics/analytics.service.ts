import PDFDocument from "pdfkit";
import { col, fn, literal, Op } from "sequelize";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { BookingType } from "../booking-type/booking-type.model.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { Service } from "../service/service/service_model.js";
import { Studio } from "../studio/studio_model.js";
import { t } from "../translation/translate.service.js";
import { BookingService } from "../booking/booking-service/booking_service_model.js";
import { Booking } from "../booking/booking_model.js";

export class AnalyticsService {
    async statsOverview(studioId: string, from: Date, to: Date) {
        try {
            const defaultBookingType = await BookingType.findOne({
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

            const kpiQuery = Booking.findAll({
                where: {
                    createdAt: {[Op.between]: [from, to],
                },
                status: "open",
                bookingTypeId: defaultBookingType.id,
                },
                attributes: [
                    [fn("SUM", col("bookingTotalPrice")), "totalRevenue"],
                    [fn("COUNT", col("id")), "bookingCount"],
                ],
                raw: true,
            });

            const uniqueCustomersQuery = Booking.count({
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
            const topServiceQuery = BookingService.findAll({
                include: [
                    {
                        model: Booking as any,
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
            const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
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

    async export(
        studioId: string,
        from: Date,
        to: Date,
        type: "csv" | "pdf",
        language: string = "de",
    ) {
        try {
            const defaultBookingType = await BookingType.findOne({
                where: {
                    studioId,
                    default: true,
                },
                raw: true,
            });
            const studio = await Studio.findByPk(studioId, { raw: true });
            if (!defaultBookingType) throw newError(ErrorEnum.NotFound);
            from.setHours(0, 0, 0, 0);
            to.setHours(23, 59, 59, 0);

            const bookings = await (Booking as any).findAll({
                where: {
                    bookingTime: {
                        [Op.between]: [from, to],
                    },
                    status: "open",
                    bookingTypeId: defaultBookingType.id,
                },
                attributes: [
                    "id",
                    "bookingTime",
                    "customerName",
                    "bookingTotalPrice",
                    "paymentType",
                    "paymentStatus",
                ],
                order: [["bookingTime", "ASC"]],
                raw: true,
            });

            const revPerDays: { [key: string]: any } = {};
            const iterDate = new Date(from);
            while (iterDate < to) {
                revPerDays[this.formatDate(iterDate)] = 0;
                iterDate.setDate(iterDate.getDate() + 1);
            }
            bookings.forEach((booking: any) => {
                revPerDays[this.formatDate(booking.bookingTime)] +=
                    booking?.bookingTotalPrice ?? 0;
            });

            if (type === "csv") return this.generateCsv(revPerDays, language);
            return await this.generateRevenuePdf(
                revPerDays,
                studio,
                from,
                to,
                language,
            );
        } catch (err: any) {
            throw new Error(err);
        }
    }

    formatDate(date: Date): string {
        return new Intl.DateTimeFormat("de-DE", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        }).format(date);
    }

    generateCsv(
        revPerDays: { [key: string]: any },
        language: string = "de",
    ): string {
        const headers = Object.keys(revPerDays);

        const headerRow = [
            t(language, "Report.Date"),
            t(language, "Report.Amount"),
        ].join(",");

        const dataRows = headers.map((row) => `${row},${revPerDays[row]}`);
        return [headerRow, ...dataRows].join("\n");
    }

    generateRevenuePdf(
        revPerDays: { [key: string]: any },
        studio: any,
        from: Date,
        to: Date,
        language = "de",
    ) {
        const doc = new PDFDocument({
            margin: 50,
        });

        doc.registerFont(
            "NotoSans",
            "./assets/fonts/Noto_Sans/NotoSans-Regular.ttf",
        );
        doc.font("NotoSans");

        const chunks: Buffer[] = [];

        doc.on("data", (chunk: any) => chunks.push(chunk));

        return new Promise<Buffer>((resolve) => {
            doc.on("end", () => {
                resolve(Buffer.concat(chunks));
            });

            doc.fontSize(20);
            doc.text(t(language, "Report.Title"));
            doc.fontSize(12);

            let y = 100;
            doc.text(studio.name, 50, y);
            y += 15;
            doc.text(`${studio.street} ${studio.streetNumber}`, 50, y);
            y += 15;
            doc.text(`${studio.postalCode} ${studio.city}`, 50, y);
            y += 20;
            doc.text(
                t(language, "Report.TimeSpan", {
                    from: this.formatDate(from),
                    to: this.formatDate(to),
                }),
                50,
                y,
            );
            y += 30;
            doc.fontSize(12);
            doc.text(t(language, "Report.Date"), 50, y);
            doc.text(t(language, "Report.Amount"), 450, y);

            doc.moveTo(50, y + 15);
            doc.lineTo(500, y + 15);
            doc.stroke();

            y += 30;
            let totalRevenue = 0;
            let i = 1;
            for (let key of Object.keys(revPerDays)) {
                doc.text(key, 50, y);
                doc.text(revPerDays[key].toFixed(2), 400, y, {
                    width: 80,
                    align: "right",
                });
                totalRevenue += revPerDays[key];
                y += 15;
                if (i % 5 === 0) y += 5;
                i += 1;
            }

            doc.moveDown();

            doc.fontSize(14);
            doc.text(t(language, "Report.Total") + `: €${totalRevenue}`);

            doc.end();
        });
    }
}
