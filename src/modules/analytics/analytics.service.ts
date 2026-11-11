import { Temporal } from "@js-temporal/polyfill";
import PDFDocument from "pdfkit";
import { col, fn, literal, Op } from "sequelize";
import {
    dayRange,
    dbValueToLocal,
    formatGermanDate,
    instantToStudioDate,
    localToDbValue,
    parseStudioDate,
    studioDayInstants,
} from "../../../helper/studio_time.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { BookingType } from "../booking-type/booking-type.model.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StatusError } from "../errors/status-error.js";
import { Service } from "../service/service/service_model.js";
import { Studio } from "../studio/studio_model.js";
import { t } from "../translation/translate.service.js";
import { BookingService } from "../booking/booking-service/booking_service_model.js";
import { Booking } from "../booking/booking_model.js";

const DEFAULT_TIMEZONE = "Europe/Berlin";
// The export builds one row per day
const MAX_RANGE_DAYS = 800;

export class AnalyticsService {
    /** @deprecated Use statsOverviewV2. Cuts days at the server's midnight and groups by the UTC date of createdAt; to be removed. */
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

    /** @deprecated Part of statsOverview; use statsOverviewV2. */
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

    /** @deprecated Part of statsOverview; use statsOverviewV2. */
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

    /** @deprecated Use exportV2. Cuts days at the server's midnight and formats dates in the server's timezone; to be removed. */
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

    /** @deprecated Formats in the server's timezone; use formatGermanDate from studio_time.js. */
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

    /** @deprecated Use generateRevenuePdfV2. */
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

    // ---------------------------------------------------------------------------------
    // V2: calendar days of the studio instead of the server's timezone
    // ---------------------------------------------------------------------------------

    // The studio and the inclusive calendar range (from, to) a client asked for
    private async resolveRangeV2(
        studioId: string,
        fromInput: unknown,
        toInput: unknown,
    ) {
        const studio = await Studio.findByPk(studioId, { raw: true });
        if (!studio) throw newError(ErrorEnum.NotFound);
        const timezone = studio.timezone || DEFAULT_TIMEZONE;

        let from: Temporal.PlainDate;
        let to: Temporal.PlainDate;
        try {
            from = parseStudioDate(fromInput, timezone);
            to = parseStudioDate(toInput, timezone);
        } catch {
            throw new StatusError("Bad date range", 400);
        }
        if (Temporal.PlainDate.compare(from, to) > 0)
            throw new StatusError("from is after to", 400);
        if (from.until(to, { largestUnit: "days" }).days > MAX_RANGE_DAYS)
            throw new StatusError("Date range too large", 400);
        return { studio, timezone, from, to };
    }

    /**
     * Replacement for statsOverview. from and to are calendar dates of the studio
     * ("YYYY-MM-DD", or an ISO instant such as a browser's local midnight, read in the
     * studio's timezone), both inclusive. Differences:
     * - the range is the studio's days: createdAt is a real instant, and the old code cut
     *   the days at the server's midnight and grouped by the UTC date, so a booking made at
     *   00:30 in Berlin counted for the previous day
     * - the range is half open, so the last second of the last day is no longer lost
     * Same response shape and value types as before. What is counted (bookings by the day
     * they were MADE, unlike export which uses the appointment day) is unchanged.
         * TODO(decision): should the dashboard count by creation day (as now) or by appointment day (bookingTime, like export)? Revenue "by day" usually means the appointment day.
         */
        async statsOverviewV2(
        studioId: string,
        fromInput: unknown,
        toInput: unknown,
    ) {
        try {
            const { timezone, from, to } = await this.resolveRangeV2(
                studioId,
                fromInput,
                toInput,
            );
            const defaultBookingType = await BookingType.findOne({
                where: { studioId, default: true },
                raw: true,
            });
            if (!defaultBookingType) throw newError(ErrorEnum.NotFound);

            const where = {
                createdAt: {
                    [Op.gte]: studioDayInstants(from, timezone).start,
                    [Op.lt]: studioDayInstants(to, timezone).end,
                },
                status: "open",
                bookingTypeId: defaultBookingType.id,
            };

            const kpiQuery = Booking.findAll({
                where,
                attributes: [
                    [fn("SUM", col("bookingTotalPrice")), "totalRevenue"],
                    [fn("COUNT", col("id")), "bookingCount"],
                ],
                raw: true,
            });
            const uniqueCustomersQuery = Booking.count({
                where: { ...where, customerId: { [Op.ne]: null } },
                distinct: true,
                col: "customerId",
            });
            const topServiceQuery = BookingService.findAll({
                include: [
                    { model: Booking as any, where, attributes: [] },
                    { model: Service, attributes: ["id", "name"] },
                ],
                attributes: ["serviceId", [fn("COUNT", col("serviceId")), "count"]],
                group: ["serviceId", "Service.id"],
                order: [[literal("count"), "DESC"]],
                limit: 1,
                raw: true,
            });
            const topEmployeeQuery = (Booking as any).findAll({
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
            // The per day series are bucketed here: grouping by DATE(createdAt) in SQL
            // would use the UTC date instead of the studio's.
            const rowsQuery = Booking.findAll({
                where,
                attributes: ["createdAt", "employeeId", "bookingTotalPrice"],
                raw: true,
            });
            const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);

            const [kpi, topEmployee, topService, uniqueCustomers, rows, employees] =
                await Promise.all([
                    kpiQuery,
                    topEmployeeQuery,
                    topServiceQuery,
                    uniqueCustomersQuery,
                    rowsQuery,
                    studioEmployeeService.getByStudioId(studioId),
                ]);

            type Bucket = { revenue: number; count: number };
            const addTo = (map: Map<string, Bucket>, day: string, price: number) => {
                const bucket = map.get(day) ?? { revenue: 0, count: 0 };
                bucket.revenue += price;
                bucket.count += 1;
                map.set(day, bucket);
            };
            const overall = new Map<string, Bucket>();
            const perEmployee = new Map<string, Map<string, Bucket>>();
            for (const row of rows as any[]) {
                const day = instantToStudioDate(
                    new Date(row.createdAt),
                    timezone,
                ).toString();
                const price = Number(row.bookingTotalPrice ?? 0);
                addTo(overall, day, price);
                if (!perEmployee.has(row.employeeId))
                    perEmployee.set(row.employeeId, new Map());
                addTo(perEmployee.get(row.employeeId)!, day, price);
            }
            const sorted = (map: Map<string, Bucket> | undefined) =>
                [...(map?.entries() ?? [])].sort(([a], [b]) => (a < b ? -1 : 1));

            return {
                kpis: (kpi as any[])[0],
                // SUM comes back as text from MySQL and COUNT as a number; kept as is
                revenueSeries: sorted(overall).map(([date, b]) => ({
                    date,
                    revenue: String(b.revenue),
                    count: b.count,
                })),
                revenuePerEmployee: (employees as any[]).map((e) => ({
                    employeeId: e.id,
                    series: sorted(perEmployee.get(e.id)).map(([date, b]) => ({
                        date,
                        revenue: String(b.revenue),
                        count: String(b.count),
                    })),
                })),
                topEmployee: (topEmployee as any[])[0] || null,
                topService: (topService as any[])[0] || null,
                uniqueCustomers,
            };
        } catch (err: any) {
            if (err instanceof StatusError) throw err;
            throw new Error(err);
        }
    }

    /**
     * Replacement for export. Appointments are counted on the studio's calendar day of
     * their stored wall-clock time, and the day list and the dates in the report come
     * from calendar dates, not from Date objects in the server's timezone.
     */
    async exportV2(
        studioId: string,
        fromInput: unknown,
        toInput: unknown,
        type: "csv" | "pdf",
        language: string = "de",
    ) {
        try {
            const { studio, from, to } = await this.resolveRangeV2(
                studioId,
                fromInput,
                toInput,
            );
            const defaultBookingType = await BookingType.findOne({
                where: { studioId, default: true },
                raw: true,
            });
            if (!defaultBookingType) throw newError(ErrorEnum.NotFound);

            // bookingTime is the studio's wall-clock time stored as if it were UTC
            const bookings = await (Booking as any).findAll({
                where: {
                    bookingTime: {
                        [Op.gte]: localToDbValue(dayRange(from).start),
                        [Op.lt]: localToDbValue(dayRange(to).end),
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
            for (
                let day = from;
                Temporal.PlainDate.compare(day, to) <= 0;
                day = day.add({ days: 1 })
            ) {
                revPerDays[formatGermanDate(day)] = 0;
            }
            for (const booking of bookings) {
                const key = formatGermanDate(
                    dbValueToLocal(new Date(booking.bookingTime)).toPlainDate(),
                );
                revPerDays[key] = (revPerDays[key] ?? 0) + (booking?.bookingTotalPrice ?? 0);
            }

            if (type === "csv") return this.generateCsv(revPerDays, language);
            return await this.generateRevenuePdfV2(
                revPerDays,
                studio,
                formatGermanDate(from),
                formatGermanDate(to),
                language,
            );
        } catch (err: any) {
            if (err instanceof StatusError) throw err;
            throw new Error(err);
        }
    }

    // generateRevenuePdf with the period as text (it formatted Date objects in the
    // server's timezone)
    generateRevenuePdfV2(
        revPerDays: { [key: string]: any },
        studio: any,
        fromText: string,
        toText: string,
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
                t(language, "Report.TimeSpan", { from: fromText, to: toText }),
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
