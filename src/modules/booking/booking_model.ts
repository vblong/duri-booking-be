import { DataTypes, Model, Optional, Sequelize } from "sequelize";
import { BookingType } from "../booking-type/booking-type.model.js";

export enum BookingPaymentStatus {
  OPEN = "open",
  PENDING = "pending",
  ERROR = "error",
  COMPLETE = "complete",
}

export enum BookingStatus {
  OPEN = "open",
  CANCEL = "cancel",
}

export enum BookingCancellationReason {
  PRICE = "price",
  SCHEDULE_CONFLICT = "schedule_conflict",
  FOUND_ALTERNATIVE = "found_alternative",
  NO_LONGER_NEEDED = "no_longer_needed",
  OTHER = "other",
}

export interface BookingAttributes {
  id: string;
  customerId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerNotes: string;
  bookingTime: Date;
  bookingEndTime: Date;
  bookingDurationInMinutes: number;
  bookingTotalPrice: number;
  paymentType: string;
  paymentStatus: BookingPaymentStatus;
  status: BookingStatus;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  employeeId: string;
  enabled: boolean; // deprecated
  bookingTypeId: string;
  dynamicEmployee: boolean;
  language: string;
  cancellationReason: BookingCancellationReason | null;
  cancellationNote: string | null;
  agree_newsletter: boolean;
}

export type BookingCreationAttributes = Optional<
  BookingAttributes,
  | "createdAt"
  | "updatedAt"
  | "cancellationNote"
  | "cancellationReason"
  | "createdBy"
  | "customerEmail"
  | "customerId"
  | "customerName"
  | "customerNotes"
  | "customerPhone"
  | "enabled"
  | "language"
  | "status"
>;

export class Booking
  extends Model<BookingAttributes, BookingCreationAttributes>
  implements BookingAttributes
{
  declare id: string;
  declare customerId: number | null;
  declare customerName: string;
  declare customerEmail: string;
  declare customerPhone: string;
  declare customerNotes: string;
  declare bookingTime: Date;
  declare bookingEndTime: Date;
  declare bookingDurationInMinutes: number;
  declare bookingTotalPrice: number;
  declare paymentType: string;
  declare paymentStatus: BookingPaymentStatus;
  declare status: BookingStatus;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare createdBy: string;
  declare employeeId: string;
  declare enabled: boolean;
  declare bookingTypeId: string;
  declare dynamicEmployee: boolean;
  declare language: string;
  declare cancellationReason: BookingCancellationReason | null;
  declare cancellationNote: string | null;
  declare agree_newsletter: boolean;
}

export function defineBooking(sequelize: Sequelize) {
  return Booking.init(
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      customerId: {
        type: DataTypes.BIGINT,
        allowNull: true,
        references: {
          model: "customer",
          key: "id",
        },
        onDelete: "SET NULL",
      },
      customerName: DataTypes.STRING,
      customerEmail: DataTypes.STRING,
      customerPhone: DataTypes.STRING,
      customerNotes: DataTypes.TEXT,
      bookingTime: {
        type: DataTypes.DATE,
      },
      bookingEndTime: { type: DataTypes.DATE },
      bookingDurationInMinutes: DataTypes.INTEGER,
      bookingTotalPrice: DataTypes.INTEGER,
      paymentType: DataTypes.STRING,
      paymentStatus: DataTypes.ENUM("open", "pending", "error", "complete"),
      status: {
        type: DataTypes.ENUM("open", "cancel"),
        defaultValue: "open",
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
      createdBy: DataTypes.CHAR(36),
      employeeId: DataTypes.CHAR(36),
      enabled: { type: DataTypes.BOOLEAN, defaultValue: true }, // deprecated
      bookingTypeId: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
          model: BookingType,
          key: "id",
        },
        onDelete: "CASCADE",
      },
      dynamicEmployee: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: "dynamic_employee",
      },
      language: {
        type: DataTypes.CHAR(5),
        allowNull: false,
        defaultValue: "de",
      },
      cancellationReason: {
        type: DataTypes.ENUM(
          "price",
          "schedule_conflict",
          "found_alternative",
          "no_longer_needed",
          "other",
        ),
        allowNull: true,
      },
      cancellationNote: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      agree_newsletter: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      sequelize,
      modelName: "Booking",
      tableName: "booking",
      timestamps: true,
      version: true,
    },
  );
}
