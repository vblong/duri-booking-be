import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface WaitListServiceAttributes {
    id: number;
    waitListId: number;
    studioId: string;
    serviceId: string;
    serviceExtraId: string;
}

export type WaitListServiceCreationAttributes = Optional<WaitListServiceAttributes, "id" | "serviceExtraId" | "serviceId">

export class WaitListService extends Model<WaitListServiceAttributes, WaitListServiceCreationAttributes> implements WaitListServiceAttributes {
    declare id: number;
    declare waitListId: number;
    declare studioId: string;
    declare serviceId: string;
    declare serviceExtraId: string;
}

export function defineWaitListService(sequelize: Sequelize) {
    return WaitListService.init(
        {
            id: {
                type: DataTypes.BIGINT,
                autoIncrement: true,
                primaryKey: true
            },
            waitListId: {
                type: DataTypes.BIGINT,
                allowNull: false,
                references: {
                    model: "wait_list",
                    key: "id"
                },
                onDelete: "CASCADE"
            },
            studioId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "studio",
                    key: "id"
                },
                onDelete: "CASCADE"
            },
            serviceId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "service",
                    key: "id"
                },
                onDelete: "CASCADE"
            },
            serviceExtraId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "serviceExtra",
                    key: "id"
                }
            }
        },
        {
            sequelize,
            modelName: "WaitListService",
            tableName: "wait_list_service",
            timestamps: true
        }
    )
}