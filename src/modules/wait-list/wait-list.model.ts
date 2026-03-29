import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum WaitListStatus {
    WAITING = 'waiting',
    CONTACTED = 'contacted',
    BOOKED = 'booked',
    CANCELLED = 'cancelled'
}

export interface WaitListAttributes {
    id: number;
    studioId: string;
    customerId: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string,
    employeeId: string;
    preferredDate: Date;
    preferredTimeFrom: string;
    preferredTimeTo: string;
    status: WaitListStatus;
    notes: string;
}

export type WaitListCreationAttributes = Optional<WaitListAttributes, "id" | "customerId" | "employeeId" | "status" | "notes">

export class WaitList extends Model<WaitListAttributes, WaitListCreationAttributes> implements WaitListAttributes {
    declare id: number;
    declare studioId: string;
    declare customerId: string;
    declare customerName: string;
    declare customerPhone: string;
    declare customerEmail: string;
    declare employeeId: string;
    declare preferredDate: Date;
    declare preferredTimeFrom: string;
    declare preferredTimeTo: string;
    declare status: WaitListStatus;
    declare notes: string;
}

export function defineWaitList(sequelize: Sequelize) {
    return WaitList.init(
        {
            id: {
                type: DataTypes.BIGINT,
                autoIncrement: true,
                primaryKey: true
            },
            studioId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "studio",
                    key: "id"
                },
                onDelete: "CASCADE",
                onUpdate: "CASCADE"
            },
            customerId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "user",
                    key: "id"
                },
                onDelete: "CASCADE",
                onUpdate: "CASCADE"
            },
            customerEmail: {
                type: DataTypes.STRING,
                allowNull: true,
            },
            customerName: {
                type: DataTypes.STRING,
                allowNull: true
            },
            customerPhone: {
                type: DataTypes.STRING,
                allowNull: true
            },
            employeeId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "user",
                    key: "id"
                },
                onDelete: "SET NULL"
            },
            notes: {
                type: DataTypes.TEXT,
                allowNull: true
            },
            preferredDate: {
                type: DataTypes.DATEONLY,
            },
            preferredTimeFrom: {
                type: DataTypes.TIME,
                allowNull: true
            },
            preferredTimeTo: {
                type: DataTypes.TIME,
                allowNull: true
            },
            status: {
                type: DataTypes.ENUM(...Object.values(WaitListStatus)),
                allowNull: false
            }
        },
        {
            sequelize,
            tableName: 'wait_list',
            modelName: "WaitList",
            timestamps: true
        }
    )
}