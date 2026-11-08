import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum StudioEmployeeDayOfWeek {
    MONDAY = "monday",
    TUESDAY = "tuesday",
    WEDNESDAY = "wednesday",
    THURSDAY = "thursday",
    FRIDAY = "friday",
    SATURDAY = "saturday",
    SUNDAY = "sunday",
}
export interface StudioEmployeeWorkingTimeAttributes {
    id: string;
    studioEmployeeId: string;
    dayOfWeek: StudioEmployeeDayOfWeek;
    startTime: string;
    endTime: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export type StudioEmployeeWorkingTimeCreationAttributes = Optional<
    StudioEmployeeWorkingTimeAttributes,
    "id" | "createdAt" | "updatedAt"
>;

export class StudioEmployeeWorkingTime
    extends Model<
        StudioEmployeeWorkingTimeAttributes,
        StudioEmployeeWorkingTimeCreationAttributes
    >
    implements StudioEmployeeWorkingTimeAttributes {
    declare id: string;
    declare studioEmployeeId: string;
    declare dayOfWeek: StudioEmployeeDayOfWeek;
    declare startTime: string;
    declare endTime: string;
    declare createdAt?: Date;
    declare updatedAt?: Date;
}

export function defineStudioEmployeeWorkingTime(sequelize: Sequelize) {
    return StudioEmployeeWorkingTime.init(
        {
            id: {
                type: DataTypes.UUID,
                defaultValue: DataTypes.UUIDV4,
                primaryKey: true,
                allowNull: false,
            },
            studioEmployeeId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "studio_employee",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
            dayOfWeek: {
                type: DataTypes.ENUM(...Object.values(StudioEmployeeDayOfWeek)),
                allowNull: false,
            },
            startTime: {
                type: DataTypes.TIME,
                allowNull: false,
                defaultValue: "00:00:00",
            },
            endTime: {
                type: DataTypes.TIME,
                allowNull: false,
                defaultValue: "23:59:59",
            },
        },
        {
            sequelize,
            modelName: "StudioEmployeeWorkingTime",
            tableName: "studio_employee_working_time",
            timestamps: true,
        },
    );
}
