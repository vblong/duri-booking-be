import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ServiceEmployeeAttributes {
  employeeId: string;
  serviceId: string;
  durationInMinutes: number;
  price: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ServiceEmployeeCreationAttributes = Optional<
  ServiceEmployeeAttributes,
  "createdAt" | "updatedAt"
>;

export class ServiceEmployee
  extends Model<ServiceEmployeeAttributes, ServiceEmployeeCreationAttributes>
  implements ServiceEmployeeAttributes {
  declare employeeId: string;
  declare serviceId: string;
  declare durationInMinutes: number;
  declare price: number;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineServiceEmployee(sequelize: Sequelize) {
  return ServiceEmployee.init(
    {
      employeeId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: "user",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      serviceId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: "service",
          key: "id",
        },
        onDelete: "CASCADE",
      },
      durationInMinutes: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      price: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    {
      sequelize,
      modelName: "ServiceEmployee",
      tableName: "service_employee",
      timestamps: true,
      indexes: [{ fields: ["employeeId", "serviceId"] }],
    },
  );
}
