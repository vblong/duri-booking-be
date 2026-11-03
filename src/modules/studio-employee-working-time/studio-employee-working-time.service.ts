import { Op } from "sequelize";
import {
    StudioEmployeeDayOfWeek,
    StudioEmployeeWorkingTime,
} from "./studio-employee-working-time.model.js";
import { isStringError } from "../../../helper/endpoint_validator.js";
import { StudioEmployeeWorkingTimeCreateDTO } from "./dto/StudioEmployeeWorkingTimeCreateDTO.js";
import {
    compareHours,
    date2DBString,
    getISOWeekDate,
} from "../../../helper/date_helper.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";

export class StudioEmployeeWorkingTimeService {
    async getAll() {
        try {
            const kt = await StudioEmployeeWorkingTime.findAll();
            return kt;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async create(input: StudioEmployeeWorkingTimeCreateDTO) {
        try {
            const { studioEmployeeId, dayOfWeek, startTime, endTime } = input;
            const error: Error | null =
                isStringError(studioEmployeeId, "studioEmployeeId") ||
                isStringError(startTime, "startTime") ||
                isStringError(endTime, "endTime") ||
                isStringError(dayOfWeek, "dayOfWeek");
            if (error) throw error;

            const existingShifts = await StudioEmployeeWorkingTime.findAll({
                where: { studioEmployeeId, dayOfWeek },
            });

            // Check weekdate exist
            if (existingShifts.some((shift) => shift.dayOfWeek === dayOfWeek)) {
                throw new Error(`Working time for ${dayOfWeek} existed`);
            }

            // Check overlapping
            const overlaps = existingShifts.some(
                (shift) => startTime < shift.endTime && endTime > shift.startTime,
            );

            if (overlaps)
                throw new Error("Time range overlaps with existing working times");

            if (compareHours(startTime, endTime) === 1)
                throw new Error(`Start time must be greater than end time`);

            const newWorkingTime = await StudioEmployeeWorkingTime.create({
                studioEmployeeId: studioEmployeeId,
                dayOfWeek: dayOfWeek,
                startTime: startTime,
                endTime: endTime,
            });
            return newWorkingTime;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getByStudioEmployeeId(studioEmployeeId: string) {
        try {
            const shifts = await StudioEmployeeWorkingTime.findAll({
                where: {
                    studioEmployeeId,
                },
            });
            return shifts;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getBusinessHoursByStudioEmployee(studioId: string, employeeId: string) {
        try {
            const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
            const relationship = await studioEmployeeService.getByStudioEmployee(
                studioId,
                employeeId,
            );
            if (!relationship) return [];
            return await this.getByStudioEmployeeId(
                relationship.get({ plain: true }).id,
            );
        } catch (err: any) {
            throw new Error(err);
        }
    }

    // employeeId & studioId: uuid
    // datetime: Date object
    async isTimeOutsideShift(
        studioId: string,
        employeeId: string,
        datetime: Date,
    ) {
        try {
            const allShifts = (
                await this.getBusinessHoursByStudioEmployee(studioId, employeeId)
            ).map((e) => e.get({ plain: true }));
            const dateTimeStr = date2DBString(datetime);
            const weekdate = getISOWeekDate(dateTimeStr.split(" ")[0]);
            const shift = allShifts.find((e) => e.dayOfWeek === weekdate.isoDayTxt);
            if (!shift) return true;

            let parts: string[] = shift.startTime.split(":");
            if (!parts[0] || !parts[1] || !parts[2])
                throw newError(ErrorEnum.BadRequest);
            const shiftStart = new Date(datetime);
            shiftStart.setHours(
                Number.parseInt(parts[0]),
                Number.parseInt(parts[1]),
                Number.parseInt(parts[2]),
            );

            parts = shift.endTime.split(":");
            if (!parts[0] || !parts[1] || !parts[2])
                throw newError(ErrorEnum.BadRequest);
            const shiftEnd = new Date(datetime);
            shiftEnd.setHours(
                Number.parseInt(parts[0]),
                Number.parseInt(parts[1]),
                Number.parseInt(parts[2]),
            );

            return datetime < shiftStart || datetime > shiftEnd;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    // async canManageStudioRelationship(studioEmployeeId: string, actorId: string) {
    //     try {
    //         const studioEmployeeService = diManager.get(DiToken.STUDIO_EMPLOYEE);
    //         const relationship =
    //             await studioEmployeeService.getById(studioEmployeeId);
    //         const canManage = await studioEmployeeService.canManageStudio(
    //             actorId,
    //             relationship.studioId,
    //         );

    //         return canManage;
    //     } catch (err: any) {
    //         throw new Error(err);
    //     }
    // }

    async updateWorkingTime(input: StudioEmployeeWorkingTime) {
        try {
            const { id, studioEmployeeId, startTime, endTime, dayOfWeek } = input;
            const error =
                isStringError(id, "id") ||
                isStringError(studioEmployeeId, "studioEmployeeId") ||
                isStringError(startTime, "startTime") ||
                isStringError(endTime, "endTime") ||
                isStringError(dayOfWeek, "dayOfWeek");

            if (error) throw error;

            const existingShifts = await StudioEmployeeWorkingTime.findAll({
                where: {
                    studioEmployeeId,
                    id: { [Op.notIn]: [id] },
                    dayOfWeek,
                },
            });

            const overlaps = existingShifts.some(
                (shift) => startTime < shift.endTime && endTime > shift.startTime,
            );

            if (overlaps)
                throw new Error("Time range overlaps with existing working times");

            if (compareHours(startTime, endTime) === 1)
                throw new Error(`Start time must be greater than end time`);

            const shift = await StudioEmployeeWorkingTime.findByPk(id);
            if (!shift) throw newError(ErrorEnum.NotFound);
            shift.startTime = startTime;
            shift.endTime = endTime;
            shift.dayOfWeek = dayOfWeek;
            await shift.save();
            return shift;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async deleteById(id: string) {
        try {
            const shift = await StudioEmployeeWorkingTime.findByPk(id);
            if (!shift) throw newError(ErrorEnum.NotFound);
            await shift.destroy();
            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async assignInitialWorkingTime(studioId: string, relationshipId: string) {
        try {
            const studioService = diManagerV2.get(DiToken.STUDIO);
            const studio = await studioService.getById(studioId);
            if (!studio) throw new Error("Error extracting studio");
            const weekdates = [
                "monday",
                "tuesday",
                "wednesday",
                "thursday",
                "friday",
                "saturday",
                "sunday",
            ];
            await Promise.all(
                weekdates
                    .filter((wd) => {
                        const startTime = studio[`${wd}OpeningTime`];
                        const endTime = studio[`${wd}ClosingTime`];
                        return !(startTime === "00:00:00" && endTime === "00:00:00");
                    })
                    .map((wd) => {
                        const startTime = studio[`${wd}OpeningTime`];
                        const endTime = studio[`${wd}ClosingTime`];
                        return this.create({
                            studioEmployeeId: relationshipId,
                            dayOfWeek: wd as StudioEmployeeDayOfWeek,
                            startTime,
                            endTime,
                        });
                    }),
            );
            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
