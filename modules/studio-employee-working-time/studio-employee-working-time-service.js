import { Op } from "sequelize";
import { isNullError, isStringError } from "../../helper/endpoint_validator.js";
import { diManager } from "../../main.js";
import { BaseService } from "../core/base-service.js";
import { SERVICE_TOKEN } from "../core/service-token.js";
import { compareHours, date2DBString, getISOWeekDate } from "../../helper/date_helper.js";

export class StudioEmployeeWorkingTimeService extends BaseService {
  async getAll() {
    try {
      const model = this.getModel();
      const kt = await model.findAll();
      return kt;
    } catch (err) {
      throw new Error(err);
    }
  }

  async create(input) {
    try {
      const { studioEmployeeId, dayOfWeek, startTime, endTime } = input;
      const error =
        isStringError(studioEmployeeId, "studioEmployeeId") ||
        isStringError(startTime, "startTime") ||
        isStringError(endTime, "endTime") ||
        isStringError(dayOfWeek, "dayOfWeek");
      if (error) throw new Error(error);
      const model = this.getModel();

      const existingShifts = await model.findAll({
        where: { studioEmployeeId, dayOfWeek },
      });

      // Check weekdate exist
      if (existingShifts.some((shift) => shift.dayOfWeek === dayOfWeek)) {
        throw new Error(`Working time for ${dayOfWeek} existed`);
      }

      // Check overlapping
      const overlaps = existingShifts.some(
        (shift) => startTime < shift.endTime && endTime > shift.startTime
      );

      if (overlaps)
        throw new Error("Time range overlaps with existing working times");

      if (compareHours(startTime, endTime) === 1)
        throw new Error(`Start time must be greater than end time`);

      const newWorkingTime = await model.create({
        studioEmployeeId: studioEmployeeId,
        dayOfWeek: dayOfWeek,
        startTime: startTime,
        endTime: endTime,
      });
      return newWorkingTime;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByStudioEmployeeId(studioEmployeeId) {
    try {
      const model = this.getModel();
      const shifts = await model.findAll({
        where: {
          studioEmployeeId,
        },
      });
      return shifts;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getBusinessHoursByStudioEmployee(studioId, employeeId) {
    try {
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const relationship = await studioEmployeeService.getByStudioEmployee(
        studioId,
        employeeId
      );
      if (!relationship) return [];
      return await this.getBusinessHoursByRelationshipId(
        relationship.get({ plain: true }).id
      );
    } catch (err) {
      throw new Error(err);
    }
  }

  // employeeId & studioId: uuid
  // datetime: Date object
  async isTimeOutsideShift(studioId, employeeId, datetime) {
    try {
      const allShifts = (
        await this.getBusinessHoursByStudioEmployee(
          studioId,
          employeeId,
        )
      ).map((e) => e.get({ plain: true }));
      const dateTimeStr = date2DBString(datetime);
      const weekdate = getISOWeekDate(dateTimeStr.split(' ')[0]);
      const shift = allShifts.find((e) => e.dayOfWeek === weekdate.isoDayTxt);
      if (!shift) return true;

      let parts = shift.startTime.split(':');
      const shiftStart = new Date(datetime);
      shiftStart.setHours(Number.parseInt(parts[0]), Number.parseInt(parts[1]), Number.parseInt(parts[2]));

      parts = shift.endTime.split(':');
      const shiftEnd = new Date(datetime);
      shiftEnd.setHours(Number.parseInt(parts[0]), Number.parseInt(parts[1]), Number.parseInt(parts[2]));

      return datetime < shiftStart || datetime > shiftEnd;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getBusinessHoursByRelationshipId(studioEmployeeId) {
    try {
      const model = this.getModel();
      const shifts = await model.findAll({
        where: {
          studioEmployeeId,
        },
      });
      return shifts;
    } catch (err) {
      throw new Error(err);
    }
  }

  async canManageStudioRelationship(studioEmployeeId, actorId) {
    try {
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE
      );
      const relationship = await studioEmployeeService.getById(
        studioEmployeeId
      );
      const canManage = await studioEmployeeService.canManageStudio(
        actorId,
        relationship.studioId
      );

      return canManage;
    } catch (err) {
      throw new Error(err);
    }
  }

  async updateWorkingTime(input) {
    try {
      const { id, studioEmployeeId, startTime, endTime, dayOfWeek, actor } =
        input;
      const error =
        isStringError(id, "id") ||
        isStringError(studioEmployeeId, "studioEmployeeId") ||
        isStringError(startTime, "startTime") ||
        isStringError(endTime, "endTime") ||
        isStringError(dayOfWeek, "dayOfWeek") ||
        isNullError(actor, "actor");

      if (error) throw new Error(err);

      const canManage = await this.canManageStudioRelationship(
        studioEmployeeId,
        actor.id
      );
      if (!canManage) throw new Error("Can't manage studio");

      const model = this.getModel();
      const existingShifts = await model.findAll({
        where: {
          studioEmployeeId,
          id: { [Op.notIn]: [id] },
          dayOfWeek,
        },
      });

      const overlaps = existingShifts.some(
        (shift) => startTime < shift.endTime && endTime > shift.startTime
      );

      if (overlaps)
        throw new new Error(
          "Time range overlaps with existing working times"
        )();

      if (compareHours(startTime, endTime) === 1)
        throw new Error(`Start time must be greater than end time`);

      const shift = await model.findByPk(id);
      if (!shift) throw new Error("Shift not found");
      shift.startTime = startTime;
      shift.endTime = endTime;
      shift.dayOfWeek = dayOfWeek;
      await shift.save();
      return shift;
    } catch (err) {
      throw new Error(err);
    }
  }

  async deleteById(id, actor) {
    try {
      const model = this.getModel();
      const shift = await model.findByPk(id);
      if (!shift) throw new Error("Not found");
      const canManage = await this.canManageStudioRelationship(
        shift.studioEmployeeId,
        actor.id
      );
      if (!canManage) throw new Error("Can't manage studio");
      await shift.destroy();
      return true;
    } catch (err) {
      throw new Error(err);
    }
  }

  async assignInitialWorkingTime(studioId, relationshipId) {
    try {
      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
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
              dayOfWeek: wd,
              startTime,
              endTime,
            });
          })
      );
      return true;
    } catch (err) {
      throw new Error(err);
    }
  }
}
