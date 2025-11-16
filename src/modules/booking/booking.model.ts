// import { DataTypes, Model, Optional, Sequelize } from "sequelize";

// export enum PaymentStatus {
//   OPEN = "open",
//   PENDING = "pending",
//   ERROR = "error",
//   COMPLETE = "complete",
//   CANCEL = "cancel",
// }

// export enum BookingStatus {
//   OPEN = "open",
//   CANCEL = "cancel",
// }

// export interface BookingAttributes {
//   id: string; //
//   customerId: string; //
//   customerName: string; //
//   customerEmail: string; //
//   customerPhone: string; //
//   customerNotes: string; //
//   bookingTime: Date; //
//   bookingEndTime: Date; //
//   bookingDurationInMinutes: number; //
//   bookingTotalPrice: number; //
//   paymentType: string; //
//   paymentStatus: PaymentStatus; //
//   status: BookingStatus;
//   createdAt?: Date;
//   updatedAt?: Date;
//   createdBy?: string;
//   employeeId: string; //
//   enabled: boolean; // deprecated
//   bookingTypeId: string; //
// }

// export type BookingCreationAttributes = Optional<
//   BookingAttributes,
//   "status" | "createdAt" | "updatedAt" | "createdBy"
// >;

// export class Booking
//   extends Model<BookingAttributes, BookingCreationAttributes>
//   implements BookingAttributes
// {
//   declare id: string;
//   declare customerId: string;
//   declare customerName: string;
//   declare customerEmail: string;
//   declare customerPhone: string;
//   declare customerNotes: string;
//   declare bookingTime: Date;
//   declare bookingEndTime: Date;
//   declare bookingDurationInMinutes: number;
//   declare bookingTotalPrice: number;
//   declare paymentType: string;
//   declare paymentStatus: PaymentStatus;
//   declare status: BookingStatus;
//   declare createdAt?: Date;
//   declare updatedAt?: Date;
//   declare createdBy?: string;
//   declare employeeId: string;
//   declare enabled: boolean;
//   declare bookingTypeId: string;
// }

// export function defineBooking(sequelize: Sequelize) {
//   return Booking.init(
//     {
//       id: { type: DataTypes.CHAR(36), primaryKey: true },
//       customerId: { type: DataTypes.CHAR(36) },
//       customerName: { type: DataTypes.STRING },
//       customerEmail: { type: DataTypes.STRING },
//       customerPhone: { type: DataTypes.STRING },
//       customerNotes: { type: DataTypes.TEXT },
//       bookingTime: { type: DataTypes.DATE },
//       bookingEndTime: { type: DataTypes.DATE },
//       bookingDurationInMinutes: { type: DataTypes.INTEGER },
//       bookingTotalPrice: { type: DataTypes.INTEGER },
//       paymentType: { type: DataTypes.STRING },
//       paymentStatus: {
//         type: DataTypes.ENUM(...Object.values(PaymentStatus)),
//       },
//       status: {
//         type: DataTypes.ENUM(...Object.values(BookingStatus)),
//         defaultValue: BookingStatus.OPEN,
//       },
//       createdAt: DataTypes.DATE,
//       updatedAt: DataTypes.DATE,
//       createdBy: DataTypes.CHAR(36),
//       employeeId: DataTypes.CHAR(36),
//       enabled: { type: DataTypes.BOOLEAN, defaultValue: true }, // deprecated
//       bookingTypeId: {
//         type: DataTypes.UUID,
//         allowNull: false,
//         references: {
//           model: "BookingType",
//           key: "id",
//         },
//         onDelete: "CASCADE",
//       },
//     },
//     {
//       sequelize,
//       modelName: "Booking",
//       tableName: "booking",
//       timestamps: true,
//     }
//   );
// }
