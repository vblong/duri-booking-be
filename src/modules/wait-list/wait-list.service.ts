import { Op, where, col } from "sequelize";
import { diManager, diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { WaitList, WaitListStatus } from "./wait-list.model.js";
import { WaitListServiceService } from "../wait-list-services/wait-list-service.service.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";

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
    async getByStudio(
        actorId: string,
        studioId: string,
        statuses: WaitListStatus[],
        dateFrom: Date,
        dateTo: Date,
        includeFlexible: boolean = false,
    ) {
        try {
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                studioId,
            );
            if (!canManage) throw new Error("Prohibited");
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

    async update(
        actorId: string,
        studioId: string,
        id: number,
        status: WaitListStatus,
        notes: string,
    ) {
        try {
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                studioId,
            );
            if (!canManage) throw new Error("Prohibited");

            const waitList = await WaitList.findByPk(id);
            if (!waitList) throw new Error("Not found");

            waitList.status = status;
            waitList.notes = notes;
            await waitList.save();
            return waitList;
        } catch (err: any) {
            throw new Error(err);
        }
    }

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
