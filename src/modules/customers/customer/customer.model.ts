import { DataTypes, Model, Optional, Sequelize } from "sequelize";
import { Gender } from "../../../enums/gender.enum.js";

export interface CustomerAttributes {
    id: number;
    userId: string;
    storeId: string;
    name: string;
    phone: string;
    email: string;
    gender: Gender;
    birthday: Date;
    note: string;
    nameVerified: boolean;
    emailVerified: boolean;
}

export type CustomerCreationAttributes = Optional<
    CustomerAttributes,
    | "id"
    | "name"
    | "birthday"
    | "email"
    | "note"
    | "nameVerified"
    | "emailVerified"
    | "userId"
    | "gender"
>;

export class Customer
    extends Model<CustomerAttributes, CustomerCreationAttributes>
    implements CustomerAttributes {
    declare id: number;
    declare userId: string;
    declare storeId: string;
    declare name: string;
    declare phone: string;
    declare email: string;
    declare gender: Gender;
    declare birthday: Date;
    declare note: string;
    declare nameVerified: boolean;
    declare emailVerified: boolean;
}

export function defineCustomer(sequelize: Sequelize) {
    return Customer.init(
        {
            id: {
                type: DataTypes.BIGINT,
                autoIncrement: true,
                primaryKey: true,
                allowNull: false,
            },
            userId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "user",
                    key: "id",
                },
            },
            storeId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "studio",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
            name: {
                type: DataTypes.STRING,
                allowNull: true,
            },
            phone: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            email: { type: DataTypes.STRING, allowNull: true },

            gender: {
                type: DataTypes.ENUM(...Object.values(Gender)),
                defaultValue: Gender.OTHER,
            },
            birthday: {
                type: DataTypes.DATEONLY,
                allowNull: true,
            },
            note: {
                type: DataTypes.TEXT,
                allowNull: true,
            },
            nameVerified: {
                type: DataTypes.BOOLEAN,
                defaultValue: false,
            },
            emailVerified: {
                type: DataTypes.BOOLEAN,
                defaultValue: false,
            },
        },
        {
            sequelize,
            tableName: "customer",
            modelName: "Customer",
            timestamps: true,
            indexes: [
                {
                    fields: ["storeId", "phone"],
                    unique: true,
                },
                {
                    fields: ["email"],
                },
                {
                    fields: ["name"],
                },
            ],
        },
    );
}
