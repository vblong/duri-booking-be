import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface ServiceExtraEmployeeAttributes {
  employeeId: string;
  serviceExtraId: string;
  durationInMinutes: number;
  price: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ServiceExtraEmployeeCreationAttributes = Optional<
  ServiceExtraEmployeeAttributes,
  "createdAt" | "updatedAt"
>;

export class ServiceExtraEmployee
  extends Model<
    ServiceExtraEmployeeAttributes,
    ServiceExtraEmployeeCreationAttributes
  >
  implements ServiceExtraEmployeeAttributes {
  declare employeeId: string;
  declare serviceExtraId: string;
  declare durationInMinutes: number;
  declare price: number;
  declare createdAt?: Date;
  declare updatedAt?: Date;
}

export function defineServiceExtraEmployee(sequelize: Sequelize) {
  return ServiceExtraEmployee.init(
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
      serviceExtraId: {
        type: DataTypes.CHAR(36),
        primaryKey: true,
        references: {
          model: "serviceExtra",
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
      modelName: "ServiceExtraEmployee",
      tableName: "serviceExtra_employee",
      timestamps: true,
      indexes: [{ fields: ["employeeId", "serviceExtraId"] }],
    },
  );
}
