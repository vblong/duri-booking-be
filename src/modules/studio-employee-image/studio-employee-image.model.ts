import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface StudioEmployeeImageAttribute {
    id: number;
    studioEmployeeId: string;
    image: string;
    storeId: string;
    createdBy?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export type StudioEmployeeImageCreationAttributes = Optional<
    StudioEmployeeImageAttribute,
    "id"
>;

export class StudioEmployeeImage
    extends Model<
        StudioEmployeeImageAttribute,
        StudioEmployeeImageCreationAttributes
    >
    implements StudioEmployeeImageAttribute {
    declare id: number;
    declare studioEmployeeId: string;
    declare image: string;
    declare storeId: string;
    declare createdBy?: string;
    declare createdAt?: Date;
    declare updatedAt?: Date;
}

export function defineStudioEmployeeImage(s: Sequelize) {
    return StudioEmployeeImage.init(
        {
            id: {
                type: DataTypes.INTEGER,
                allowNull: false,
                primaryKey: true,
                autoIncrement: true,
            },
            studioEmployeeId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "studio_employee",
                    key: "id",
                },
                onDelete: "CASCADE",
                onUpdate: "CASCADE",
            },
            image: {
                type: DataTypes.STRING(255),
                allowNull: false,
            },
            createdBy: {
                type: DataTypes.CHAR(36),
                references: {
                    model: "user",
                    key: "id",
                },
                onDelete: "SET NULL",
            },
            storeId: {
                type: DataTypes.CHAR(36),
                references: {
                    model: "studio",
                    key: "id",
                },
                onDelete: "CASCADE",
                onUpdate: "CASCADE",
            },
        },
        {
            sequelize: s,
            modelName: "StudioEmployeeImage",
            tableName: "studio_employee_image",
            timestamps: true,
            indexes: [{ fields: ["id"] }],
        },
    );
}
