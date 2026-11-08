import { DataTypes, Model, Optional, Sequelize } from "sequelize";

// Reusable time validation function
function createTimeValidator(fieldName: string) {
  return {
    isTimeFormat(value: string) {
      if (value) {
        const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;
        if (!timeRegex.test(value)) {
          throw new Error(`${fieldName} must be in format HH:MM:SS`);
        }
        const [hours, minutes, seconds] = value.split(":").map(Number);
        console.log(`"DEBUG ====== ${hours} ${minutes} ${seconds}`);
        if (
          hours === undefined ||
          minutes === undefined ||
          seconds === undefined
        )
          throw new Error(`${value} is not a valid time string`);
        if (
          hours < 0 ||
          hours > 23 ||
          minutes < 0 ||
          minutes > 59 ||
          seconds < 0 ||
          seconds > 59
        ) {
          throw new Error(`${fieldName} must be between 00:00:00 and 23:59:59`);
        }
      }
    },
  };
}

export interface StudioAttributes {
  id: string;
  name: string;
  description: string;
  street: string;
  streetNumber: string;
  postalCode: string;
  email: string;
  phone: string;
  image: string;
  city: string;
  mondayOpeningTime: string;
  mondayClosingTime: string;
  tuesdayOpeningTime: string;
  tuesdayClosingTime: string;
  wednesdayOpeningTime: string;
  wednesdayClosingTime: string;
  thursdayOpeningTime: string;
  thursdayClosingTime: string;
  fridayOpeningTime: string;
  fridayClosingTime: string;
  saturdayOpeningTime: string;
  saturdayClosingTime: string;
  sundayOpeningTime: string;
  sundayClosingTime: string;
  createdAt?: Date;
  updatedAt?: Date;
  createdBy: string;
  timezone: string;
  handle: string;
}

export type StudioCreationAttributes = Optional<
  StudioAttributes,
  | "mondayOpeningTime"
  | "mondayClosingTime"
  | "tuesdayClosingTime"
  | "tuesdayOpeningTime"
  | "wednesdayClosingTime"
  | "wednesdayOpeningTime"
  | "thursdayClosingTime"
  | "thursdayOpeningTime"
  | "fridayClosingTime"
  | "fridayOpeningTime"
  | "saturdayClosingTime"
  | "saturdayOpeningTime"
  | "sundayClosingTime"
  | "sundayOpeningTime"
  | "timezone"
>;

export class Studio
  extends Model<StudioAttributes, StudioCreationAttributes>
  implements StudioAttributes {
  declare id: string;
  declare name: string;
  declare description: string;
  declare street: string;
  declare streetNumber: string;
  declare postalCode: string;
  declare email: string;
  declare phone: string;
  declare image: string;
  declare city: string;
  declare mondayOpeningTime: string;
  declare mondayClosingTime: string;
  declare tuesdayOpeningTime: string;
  declare tuesdayClosingTime: string;
  declare wednesdayOpeningTime: string;
  declare wednesdayClosingTime: string;
  declare thursdayOpeningTime: string;
  declare thursdayClosingTime: string;
  declare fridayOpeningTime: string;
  declare fridayClosingTime: string;
  declare saturdayOpeningTime: string;
  declare saturdayClosingTime: string;
  declare sundayOpeningTime: string;
  declare sundayClosingTime: string;
  declare createdAt?: Date;
  declare updatedAt?: Date;
  declare createdBy: string;
  declare timezone: string;
  declare handle: string;
}

export function defineStudio(sequelize: Sequelize) {
  return Studio.init(
    {
      id: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
      },
      name: { type: DataTypes.STRING, allowNull: false },
      description: { type: DataTypes.TEXT },
      street: { type: DataTypes.STRING },
      streetNumber: { type: DataTypes.STRING },
      postalCode: { type: DataTypes.STRING },
      email: {
        type: DataTypes.STRING,
        unique: false,
        allowNull: false,
      },
      phone: { type: DataTypes.STRING, allowNull: false },
      image: { type: DataTypes.TEXT },
      city: { type: DataTypes.STRING },
      // Monday
      mondayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("mondayOpeningTime"),
      },
      mondayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("mondayClosingTime"),
      },
      // Tuesday
      tuesdayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("tuesdayOpeningTime"),
      },
      tuesdayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("tuesdayClosingTime"),
      },
      // Wednesday
      wednesdayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("wednesdayOpeningTime"),
      },
      wednesdayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("wednesdayClosingTime"),
      },
      // Thursday
      thursdayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("thursdayOpeningTime"),
      },
      thursdayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("thursdayClosingTime"),
      },
      // Friday
      fridayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("fridayOpeningTime"),
      },
      fridayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("fridayClosingTime"),
      },
      // Saturday
      saturdayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("saturdayOpeningTime"),
      },
      saturdayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("saturdayClosingTime"),
      },
      // Sunday
      sundayOpeningTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "10:00:00",
        validate: createTimeValidator("sundayOpeningTime"),
      },
      sundayClosingTime: {
        type: DataTypes.TIME,
        allowNull: false,
        defaultValue: "18:00:00",
        validate: createTimeValidator("sundayClosingTime"),
      },
      createdAt: { type: DataTypes.DATE },
      updatedAt: { type: DataTypes.DATE },
      createdBy: { type: DataTypes.CHAR(36), allowNull: false },
      timezone: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "Europe/Berlin",
      },
      handle: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
      },
    },
    {
      sequelize,
      tableName: "studio",
      timestamps: true,
      validate: {
        async validateBusinessHours() {
          const days = [
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday",
            "sunday",
          ];

          for (const day of days) {
            const openingTime: any = this[`${day}OpeningTime`];
            const closingTime: any = this[`${day}ClosingTime`];

            // If both times are 00:00:00, it means closed (valid)
            if (openingTime === "00:00:00" && closingTime === "00:00:00") {
              continue;
            }

            // If one is 00:00:00 but not the other, it's invalid
            if (
              (openingTime === "00:00:00" && closingTime !== "00:00:00") ||
              (openingTime !== "00:00:00" && closingTime === "00:00:00")
            ) {
              throw new Error(
                `${day} must be either open (both times set) or closed (both times 00:00:00)`,
              );
            }

            // For open days, closing time must be after opening time
            if (openingTime !== "00:00:00" && closingTime !== "00:00:00") {
              if (openingTime >= closingTime) {
                throw new Error(
                  `${day} closing time must be after opening time`,
                );
              }
            }
          }
        },
      },
    },
  );
}
