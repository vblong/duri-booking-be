import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface CustomerProfileAttributes {
    customerId: number;
    totalVisits: number;
    totalSpent: number;
    avgSpent: number;
    lastVisitAt: Date;
    favServiceId: string;
    favEmployeeId: string;
    noShowCount: number;
    cancelCount: number;
}

export type CustomerProfileCreationAttributes = Optional<
    CustomerProfileAttributes,
    | "avgSpent"
    | "cancelCount"
    | "favEmployeeId"
    | "favServiceId"
    | "lastVisitAt"
    | "noShowCount"
    | "totalSpent"
    | "totalVisits"
>;

export class CustomerProfile
    extends Model<CustomerProfileAttributes, CustomerProfileCreationAttributes>
    implements CustomerProfileAttributes {
    declare customerId: number;
    declare totalVisits: number;
    declare totalSpent: number;
    declare avgSpent: number;
    declare lastVisitAt: Date;
    declare favServiceId: string;
    declare favEmployeeId: string;
    declare noShowCount: number;
    declare cancelCount: number;
}

export function defineCustomerProfile(sequelize: Sequelize) {
    return CustomerProfile.init(
        {
            customerId: {
                type: DataTypes.BIGINT,
                allowNull: false,
                primaryKey: true,
                references: {
                    model: "customer",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
            avgSpent: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
            cancelCount: { type: DataTypes.BIGINT, defaultValue: 0 },
            favEmployeeId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "user",
                    key: "id",
                },
                onDelete: "SET NULL",
            },
            favServiceId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "service",
                    key: "id",
                },
                onDelete: "SET NULL",
            },
            lastVisitAt: {
                type: DataTypes.DATE,
                allowNull: true,
            },
            noShowCount: {
                type: DataTypes.INTEGER,
                defaultValue: 0,
            },
            totalSpent: {
                type: DataTypes.DECIMAL(10, 2),
                defaultValue: 0,
            },
            totalVisits: {
                type: DataTypes.DECIMAL(10, 2),
                defaultValue: 0,
            },
        },
        {
            sequelize,
            tableName: "customer_profile",
            modelName: "CustomerProfile",
            timestamps: true,
        },
    );
}
