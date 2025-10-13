import { Op } from "sequelize";
import { isNullError, isStringError } from "../../helper/endpoint_validator.js";
import { diManager } from "../../main.js";
import { BaseService } from "../core/base-service.js";
import { SERVICE_TOKEN } from "../core/service-token.js";

export class StudioEmployeeWorkingTimeService extends BaseService {
  async getAll() {
    try {
      const model = this.getModel();
      const kt = await model.findAll();
      return Promise.resolve(kt);
    } catch (err) {
      return Promise.reject(new Error(err));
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
      if (error) return Promise.reject(new Error(error));
      const model = this.getModel();

      const existingShifts = await model.findAll({
        where: { studioEmployeeId, dayOfWeek },
      });

      // Check weekdate exist
      if (existingShifts.find((shift) => shift.dayOfWeek === dayOfWeek)) {
        return Promise.reject(
          new Error(`Working time for ${dayOfWeek} existed`)
        );
      }

      // Check overlapping
      const overlaps = existingShifts.some(
        (shift) => startTime < shift.endTime && endTime > shift.startTime
      );

      if (overlaps)
        return Promise.reject(
          new Error("Time range overlaps with existing working times")
        );

      const newWorkingTime = await model.create({
        studioEmployeeId: studioEmployeeId,
        dayOfWeek: dayOfWeek,
        startTime: startTime,
        endTime: endTime,
      });
      return Promise.resolve(newWorkingTime);
    } catch (err) {
      return Promise.reject(new Error(err));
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
      return Promise.resolve(shifts);
    } catch (err) {
      return Promise.reject(new Error(err));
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
      if (!relationship) return Promise.resolve([]);
      return await this.getBusinessHoursByRelationshipId(
        relationship.get({ plain: true }).id
      );
    } catch (err) {
      return Promise.reject(new Error(err));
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
      return Promise.resolve(shifts);
    } catch (err) {
      return Promise.reject(new Error(err));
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

      return Promise.resolve(canManage);
    } catch (err) {
      return Promise.reject(new Error(err));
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
      if (error) return Promise.reject(new Error(err));

      const canManage = await this.canManageStudioRelationship(
        studioEmployeeId,
        actor.id
      );
      if (!canManage) return Promise.reject(new Error("Can't manage studio"));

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
        return Promise.reject(
          new Error("Time range overlaps with existing working times")
        );

      const shift = await model.findByPk(id);
      shift.startTime = startTime;
      shift.endTime = endTime;
      shift.dayOfWeek = dayOfWeek;
      await shift.save();
      return Promise.resolve(shift);
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }

  async deleteById(id, actor) {
    try {
      const model = this.getModel();
      const shift = await model.findByPk(id);
      if (!shift) return Promise.reject(new Error("Not found"));
      const canManage = await this.canManageStudioRelationship(
        shift.studioEmployeeId,
        actor.id
      );
      if (!canManage) return Promise.reject(new Error("Can't manage studio"));
      await shift.destroy();
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(new Error(err));
    }
  }
}
