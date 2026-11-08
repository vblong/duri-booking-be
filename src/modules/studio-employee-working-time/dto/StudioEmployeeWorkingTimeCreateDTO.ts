import { StudioEmployeeDayOfWeek } from "../studio-employee-working-time.model.js";

export interface StudioEmployeeWorkingTimeCreateDTO {
    studioEmployeeId: string;
    dayOfWeek: StudioEmployeeDayOfWeek;
    startTime: string;
    endTime: string;
    createdAt?: Date;
    updatedAt?: Date;
}
