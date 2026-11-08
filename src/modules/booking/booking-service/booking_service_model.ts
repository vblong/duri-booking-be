import { DataTypes, Model, Sequelize } from "sequelize";
//
export interface BookingServiceAttributes {
  id: string;
  bookingId: string;
  serviceId: string;
}

export class BookingService extends Model<BookingServiceAttributes> implements BookingServiceAttributes {
  declare id: string;
  declare bookingId: string;
  declare serviceId: string;
}

export function defineBookingService(sequelize: Sequelize) {
  return BookingService.init(
    {
      id: { type: DataTypes.CHAR(36), primaryKey: true },
      bookingId: {
        type: DataTypes.CHAR(36),
        references: {
          model: "Booking",
          key: "id",
        },
      },
      serviceId: {
        type: DataTypes.CHAR(36),
      },
    },
    {
      sequelize,
      modelName: "BookingService",
      tableName: "booking_service",
      timestamps: false,
    },
  );
}
