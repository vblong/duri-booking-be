import { DataTypes, Model, Sequelize } from "sequelize";

export enum CustomerTagType {
    SYSTEM = "system",
    CUSTOM = "custom",
}

export interface CustomerTagAttributes {
    id: number;
    storeId: string;
    name: string;
    type: CustomerTagType;
}

export class CustomerTag
    extends Model<CustomerTagAttributes>
    implements CustomerTagAttributes {
    declare id: number;
    declare storeId: string;
    declare name: string;
    declare type: CustomerTagType;
}

export function defineCustomerTag(sequelize: Sequelize) {
    return CustomerTag.init(
        {
            id: {
                type: DataTypes.BIGINT,
                primaryKey: true,
                autoIncrement: true,
            },
            name: {
                type: DataTypes.CHAR(255),
                allowNull: false,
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
            type: {
                type: DataTypes.ENUM(...Object.values(CustomerTagType)),
                allowNull: false,
                defaultValue: CustomerTagType.CUSTOM,
            },
        },
        {
            sequelize,
            tableName: "customer_tag",
            modelName: "CustomerTag",
            timestamps: true,
        },
    );
}
