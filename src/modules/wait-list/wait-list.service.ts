import { Temporal } from "@js-temporal/polyfill";
import { col, Op, where } from "sequelize";
import { parseStudioDate, studioDateDaysAgo } from "../../../helper/studio_time.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StatusError } from "../errors/status-error.js";
import { Studio } from "../studio/studio_model.js";
import { WaitListServiceService } from "../wait-list-services/wait-list-service.service.js";
import { WaitList, WaitListStatus } from "./wait-list.model.js";

const DEFAULT_TIMEZONE = "Europe/Berlin";

export class WaitListService {
    // create (client)
    async create(input: WaitList) {
        try {
            const entry = await WaitList.create(input);
            return entry;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    // get by studio and date ranges
    /** @deprecated Use getByStudioV2. Takes the UTC date of the instant it is given, which is the wrong calendar day for a client sending local midnight; to be removed. */
    async getByStudio(
        studioId: string,
        statuses: WaitListStatus[],
        dateFrom: Date,
        dateTo: Date,
        includeFlexible: boolean = false,
    ) {
        try {
            const startDate = dateFrom.toISOString().slice(0, 10);
            const endDate = dateTo.toISOString().slice(0, 10);
            const dateFilter: any = [
                { preferredDate: { [Op.between]: [startDate, endDate] } },
            ];
            if (includeFlexible)
                dateFilter.push(where(col("preferredDate"), Op.is, null));
            const entries: WaitList[] = await WaitList.findAll({
                where: {
                    status: { [Op.in]: statuses },
                    studioId: studioId,
                    [Op.or]: dateFilter,
                },
                raw: true,
            });
            const waitListServiceService: WaitListServiceService = diManagerV2.get(
                SERVICE_TOKEN.WAIT_LIST_SERVICE,
            );
            const servicesOfWaitList = await Promise.all(
                entries.map((e) => waitListServiceService.getByWaitListId(e.id)),
            );
            return entries.map((e) => ({
                ...e,
                services: servicesOfWaitList.find((f) => f.waitListId === e.id),
            }));
        } catch (err: any) {
            throw new Error(err);
        }
    }

    /**
     * Replacement for getByStudio. dateFrom and dateTo are calendar dates of the studio
     * ("YYYY-MM-DD", or an ISO instant such as a browser's local midnight, which is read in
     * the studio's timezone), both inclusive. The old one took the UTC date of the instant,
     * so a client in Berlin sending "midnight of the 10th" asked for the 9th.
     */
    async getByStudioV2(
        studioId: string,
        statuses: unknown,
        dateFrom: unknown,
        dateTo: unknown,
        includeFlexible: unknown,
    ) {
        const validStatuses = Object.values(WaitListStatus) as string[];
        if (
            !Array.isArray(statuses) ||
            statuses.length === 0 ||
            !statuses.every((s) => validStatuses.includes(s))
        )
            throw new StatusError("statuses is invalid", 400);

        const studio = await Studio.findByPk(studioId, { raw: true });
        if (!studio) throw newError(ErrorEnum.NotFound);
        const timezone = studio.timezone || DEFAULT_TIMEZONE;

        let from: Temporal.PlainDate;
        let to: Temporal.PlainDate;
        try {
            from = parseStudioDate(dateFrom, timezone);
            to = parseStudioDate(dateTo, timezone);
        } catch {
            throw new StatusError("Bad date range", 400);
        }
        if (Temporal.PlainDate.compare(from, to) > 0)
            throw new StatusError("dateFrom is after dateTo", 400);

        // getByStudio uses the UTC date of what it gets: UTC midnight of the date is exact
        return this.getByStudio(
            studioId,
            statuses as WaitListStatus[],
            new Date(`${from.toString()}T00:00:00.000Z`),
            new Date(`${to.toString()}T00:00:00.000Z`),
            includeFlexible === true,
        );
    }

    async update(id: number, status: WaitListStatus, notes: string) {
        try {
            const waitList = await WaitList.findByPk(id);
            if (!waitList) throw newError(ErrorEnum.NotFound);

            waitList.status = status;
            waitList.notes = notes;
            await waitList.save();
            return waitList;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    /** @deprecated Use deleteOldEntriesV2. "7 days ago" is a real instant compared with a calendar date and ignores each studio's own calendar day; to be removed. */
    async deleteOldEntries() {
        try {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            await WaitList.destroy({
                where: {
                    preferredDate: {
                        [Op.lt]: sevenDaysAgo,
                    },
                },
            });
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    /**
     * Replacement for deleteOldEntries: removes entries whose preferred day is more than 7
     * days in the past on the calendar of the studio they belong to.
     */
    async deleteOldEntriesV2() {
        try {
            const studios = await Studio.findAll({
                attributes: ["id", "timezone"],
                raw: true,
            });
            for (const studio of studios) {
                const cutoff = studioDateDaysAgo(
                    studio.timezone || DEFAULT_TIMEZONE,
                    7,
                ).toString();
                await WaitList.destroy({
                    where: {
                        studioId: studio.id,
                        preferredDate: { [Op.lt]: cutoff as any },
                    },
                });
            }
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async deleteById(id: number) {
        try {
            const entry = await WaitList.findByPk(id);
            if (!entry) throw newError(ErrorEnum.NotFound);
            await entry.destroy();
            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
