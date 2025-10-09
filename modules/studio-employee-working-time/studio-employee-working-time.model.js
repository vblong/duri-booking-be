import { DataTypes } from "sequelize";
import { StudioEmployee } from "../../db/model_registry.js";

export function defineStudioEmployeeWorkingTime(sequelize) {
  return sequelize.define(
    "StudioEmployeeWorkingTime",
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
          model: StudioEmployee,
          key: "id",
        },
        onDelete: "CASCADE",
      },
      dayOfWeek: {
        type: DataTypes.ENUM(
          "monday",
          "tuesday",
          "wednesday",
          "thursday",
          "friday",
          "saturday",
          "sunday"
        ),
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
      tableName: "studio_employee_working_time",
      timestamps: true,
    }
  );
}
